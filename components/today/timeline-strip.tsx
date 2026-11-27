"use client";

import { motion, cancelFrame, frame, useAnimate } from "motion/react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { springs } from "@/lib/motion";
import { formatClock } from "@/lib/schedule/format";
import { useSubjectFocusProps } from "@/lib/today/focus";
import type { StripClass, WeekDay } from "@/lib/today/model";
import { dayLanes } from "@/lib/schedule/changes";
import { useMotionAllowed } from "@/lib/use-motion-allowed";
import { useTransition } from "@/lib/use-transition";
import { DeadlinePopover, ClassPopover, type MoveClass } from "./ribbon-popover";

export type { StripClass } from "@/lib/today/model";

/** Shared-layout id: onboarding's horizon line becomes this strip during the assembly. */
export const TIMELINE_LAYOUT_ID = "today-timeline";

const DAY_START_H = 8;
const DAY_END_H = 20;

/** Pixel-free geometry for one day: % positions across 08:00–20:00. */
export function dayGeometry(dayMs: number) {
  const d = new Date(dayMs);
  const at = (h: number, m = 0) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), h, m).getTime();
  const start = at(DAY_START_H);
  const span = at(DAY_END_H) - start;
  return {
    at,
    start,
    span,
    frac: (ms: number) => Math.min(Math.max(ms - start, 0), span) / span,
    pct: (ms: number) => `${(Math.min(Math.max(ms - start, 0), span) / span) * 100}%`,
    width: (a: number, b: number) => `${(Math.max(0, Math.min(b, start + span) - Math.max(a, start)) / span) * 100}%`,
    contains: (ms: number) => ms >= start && ms <= start + span,
  };
}

const HOURS = Array.from({ length: DAY_END_H - DAY_START_H + 1 }, (_, i) => DAY_START_H + i);
const QUARTERS = Array.from({ length: (DAY_END_H - DAY_START_H) * 4 + 1 }, (_, i) => i);
/** Where the ruled line sits, and where the blocks start below it (px). */
const RULE_Y = 26;
const BLOCK_Y = 36;
const BLOCK_H = 52;

/** Where a block sits: the full row, or its share of it when classes overlap (2 px apart). */
function laneBox({ lane, lanes }: { lane: number; lanes: number }) {
  const h = BLOCK_H / lanes;
  return { top: BLOCK_Y + lane * h, height: lanes > 1 ? h - 2 : BLOCK_H };
}

/** The face of a class on the ribbon (shared by the real button and the non-interactive ghost). */
function BlockFace({ c, now, ghost, compact = false }: { c: StripClass; now: number; ghost: boolean; compact?: boolean }) {
  const skipped = c.status === "cancelled";
  const past = !ghost && !skipped && c.end <= now;
  const current = !ghost && !skipped && c.start <= now && now < c.end;
  const elapsed = current ? Math.min(100, ((now - c.start) / (c.end - c.start)) * 100) : 0;
  return (
    <span
      className="relative flex h-full w-full flex-col justify-center overflow-hidden rounded-chip px-2.5 text-left text-sm"
      style={{
        background: ghost ? "transparent" : `color-mix(in oklab, ${c.color} ${past || skipped ? 6 : 15}%, var(--surface-2))`,
        border: ghost || skipped ? "1px dashed var(--border-strong)" : undefined,
        borderLeft: ghost || skipped ? undefined : `3px solid ${past ? `color-mix(in oklab, ${c.color} 45%, var(--surface-2))` : c.color}`,
        // dimmed by colour, never by opacity: the words stay readable (4.5:1) on a class that is over or skipped
        opacity: ghost ? 0.55 : 1,
      }}
    >
      {current && (
        // elapsed fill: advances with the clock, no loop
        <span aria-hidden className="absolute inset-y-0 left-0" style={{ width: `${elapsed}%`, background: `color-mix(in oklab, ${c.color} 22%, transparent)` }} />
      )}
      <span className={`relative truncate ${ghost ? "text-text-faint" : past || skipped ? "font-medium text-text-muted" : "font-medium"} ${skipped ? "line-through" : ""}`}>{c.title}</span>
      {" "}
      <span className={`tabular relative truncate text-xs ${current ? "text-text" : "text-text-muted"} ${compact ? "sr-only" : ""}`}>{skipped ? "Skipped" : ghost ? formatClock(c.start) : `${formatClock(c.start)}–${formatClock(c.end)}${c.status === "moved" ? " · moved" : c.status === "extra" ? " · extra" : ""}`}</span>
    </span>
  );
}

/** One class: a popover trigger that also takes part in linked highlighting. */
function RibbonBlock({
  c,
  now,
  g,
  index,
  roving,
  onRove,
  open,
  onOpenChange,
  onSkip,
  onRestore,
  onMove,
  enter,
  lane = { lane: 0, lanes: 1 },
  day,
}: {
  enter: boolean;
  c: StripClass;
  now: number;
  g: ReturnType<typeof dayGeometry>;
  index: number;
  roving: boolean;
  onRove: (i: number) => void;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSkip: (slotId: string, date: string) => void;
  onRestore: (exceptionId: string) => void;
  onMove?: MoveClass;
  /** this block's lane when classes overlap (a class moved onto another one) */
  lane?: { lane: number; lanes: number };
  /** the day's classes, so the move form can warn about a clash */
  day: StripClass[];
}) {
  const allowed = useMotionAllowed();
  const focus = useSubjectFocusProps(c.subjectId, "ribbon");
  const current = c.status !== "cancelled" && c.start <= now && now < c.end;
  const lift = useLift(`${c.start}-${c.end}`, allowed);
  return (
    <motion.div
      data-subject={c.subjectId}
      // a moved class slides to its new time ("drop"); only its time changing triggers this
      layout={allowed ? "position" : false}
      layoutDependency={`${c.start}-${c.end}-${lane.lane}/${lane.lanes}`}
      transition={springs.settle}
      style={{ "--tint": c.color, left: g.pct(c.start), width: g.width(c.start, c.end), ...laneBox(lane) } as React.CSSProperties}
      className="absolute transition-opacity duration-150"
      {...focus}
    >
      {/* the entrance animates this inner layer: the outer one carries the linked-highlight dimming */}
      <motion.div
        className="h-full"
        initial={enter ? { opacity: 0, y: 6 } : false}
        animate={{ opacity: 1, y: 0 }}
        transition={{ ...springs.settle, opacity: { duration: 0.3, delay: 0.28 + index * 0.03 }, y: { ...springs.settle, delay: 0.28 + index * 0.03 } }}
      >
      <div ref={lift} className="h-full">
      <ClassPopover cls={c} open={open} onOpenChange={onOpenChange} onSkip={onSkip} onRestore={onRestore} onMove={onMove} day={day}>
        <button
          type="button"
          data-ribbon-item
          tabIndex={roving ? 0 : -1}
          onFocus={() => onRove(index)}
          aria-current={current ? "time" : undefined}
          aria-label={c.status === "cancelled" ? `${c.title} Skipped, ${formatClock(c.start)} to ${formatClock(c.end)}` : `${c.title} ${formatClock(c.start)}–${formatClock(c.end)}${c.status === "moved" ? ", moved" : c.status === "extra" ? ", extra class" : ""}`}
          className={`block h-full w-full rounded-chip transition-[transform,box-shadow] duration-150 ${allowed ? "hover:-translate-y-0.5 hover:shadow-elev-2" : ""}`}
        >
          <BlockFace c={c} now={now} ghost={false} compact={lane.lanes > 1} />
        </button>
      </ClassPopover>
      </div>
      </motion.div>
    </motion.div>
  );
}

/**
 * "The class lifts and drops into its new slot" (PLAN_V2_MOTION §4): when a class's time
 * changes (moved, or the move undone) it rises 8 px and grows 3% as it slides, then settles.
 * Never on first render, never under reduced motion.
 */
function useLift(key: string, allowed: boolean) {
  const [scope, animate] = useAnimate<HTMLDivElement>();
  const last = useRef(key);
  useEffect(() => {
    if (last.current === key) return;
    last.current = key;
    if (!allowed || !scope.current) return;
    animate(scope.current, { y: [0, -8, 0], scale: [1, 1.03, 1] }, { duration: 0.5, times: [0, 0.35, 1], ease: ["easeOut", "easeIn"] });
  }, [key, allowed, animate, scope]);
  return scope;
}

/**
 * The Ribbon: today's classes on a ruled 08:00-20:00 scale. A vermilion "Now" tab hangs from
 * the rule and moves with the clock; the class in progress fills as it elapses; blocks open
 * a popover (open the subject, skip today with Undo, edit in Schedule); deadlines due today
 * sit on the rule as diamonds. Nothing loops. With no timetable it shows a ghost day and a
 * prompt to build one (never an empty box). `interactive={false}` is onboarding's hand-off:
 * the same picture, with no popovers.
 */
export function TimelineStrip({
  now,
  classes,
  pins,
  hasTimetable,
  interactive = true,
  showNow = true,
  enter = false,
  onSkipClass = () => {},
  onRestoreClass = () => {},
  onMoveClass,
  onCompleteDeadline = () => {},
}: {
  now: number;
  /** false for another day (`?date=`): no Now tab, no hairline through the day */
  showNow?: boolean;
  classes: StripClass[];
  pins: { id: string; title: string; at: number }[];
  hasTimetable: boolean;
  interactive?: boolean;
  /** play the entrance: ticks fade in, blocks rise in turn, the Now tab drops last */
  enter?: boolean;
  onSkipClass?: (slotId: string, date: string) => void;
  onRestoreClass?: (exceptionId: string) => void;
  onMoveClass?: MoveClass;
  onCompleteDeadline?: (id: string) => void;
}) {
  const allowed = useMotionAllowed();
  const slide = useTransition(springs.settle);
  const g = dayGeometry(now);
  const stripRef = useRef<HTMLDivElement>(null);
  const [rov, setRov] = useState(0);
  const [openId, setOpenId] = useState<string | null>(null);

  // Ghost day: believable example capsules, clearly not real data.
  const ghost: StripClass[] = [
    { id: "g1", subjectId: "", title: "Lecture", start: g.at(9), end: g.at(10, 30), color: "var(--border-strong)" },
    { id: "g2", subjectId: "", title: "Lab", start: g.at(11, 30), end: g.at(13, 30), color: "var(--border-strong)" },
    { id: "g3", subjectId: "", title: "Tutorial", start: g.at(15), end: g.at(16), color: "var(--border-strong)" },
  ];
  const real = hasTimetable && interactive;
  const shown = hasTimetable ? classes : ghost;
  const lanes = dayLanes(shown);
  const nowIn = showNow && g.contains(now);
  const nowFrac = g.frac(now);
  // The Now bookmark moves by `transform` (compositor), so it needs the track's width in pixels.
  const [trackEl, setTrackEl] = useState<HTMLDivElement | null>(null);
  const [trackW, setTrackW] = useState(0);
  useEffect(() => {
    if (!trackEl) return;
    const ro = new ResizeObserver(([e]) => setTrackW(e.contentRect.width));
    ro.observe(trackEl);
    return () => ro.disconnect();
  }, [trackEl]);

  // On a phone the day is wider than the screen: it scrolls sideways and opens with Now centred.
  // Measure in Motion's read phase and scroll in its render phase, so this never interleaves a
  // layout read with the entrance's writes (MotionScore "frame thrashing").
  useEffect(() => {
    let left: number | null = null;
    const read = () => {
      const el = stripRef.current;
      if (!el || el.scrollWidth <= el.clientWidth) return;
      const target = nowIn ? nowFrac * el.scrollWidth - el.clientWidth / 2 : 0;
      left = Math.max(0, Math.min(target, el.scrollWidth - el.clientWidth));
    };
    const write = () => {
      if (left !== null && stripRef.current) stripRef.current.scrollLeft = left;
    };
    frame.read(read);
    frame.render(write);
    return () => {
      cancelFrame(read);
      cancelFrame(write);
    };
    // once per mount; Now moves a few pixels a minute, the student may be scrolling
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ←/→ move between blocks in time order, Home/End jump to the ends (roving tabindex)
  const onKeyDown = (e: React.KeyboardEvent) => {
    if (!(e.target as HTMLElement).closest("[data-ribbon-item]")) return;
    const items = [...(stripRef.current?.querySelectorAll<HTMLElement>("[data-ribbon-item]") ?? [])];
    const at = items.indexOf((e.target as HTMLElement).closest("[data-ribbon-item]") as HTMLElement);
    const to = e.key === "ArrowRight" ? at + 1 : e.key === "ArrowLeft" ? at - 1 : e.key === "Home" ? 0 : e.key === "End" ? items.length - 1 : -1;
    if (to < 0 || to >= items.length) return;
    e.preventDefault();
    items[to].focus();
  };

  return (
    <motion.div
      ref={stripRef}
      layoutId={TIMELINE_LAYOUT_ID}
      className="relative h-[8.25rem] overflow-x-auto overscroll-x-contain border border-border bg-surface-1 [scrollbar-width:thin] md:overflow-visible"
      style={{ borderRadius: "var(--radius-card)" }}
      aria-label={hasTimetable ? "Today's classes" : "No timetable yet"}
      onKeyDown={real ? onKeyDown : undefined}
    >
      <div className={`h-full px-5 ${hasTimetable ? "min-w-[760px] md:min-w-0" : ""}`}>
      <div ref={setTrackEl} className="relative h-full">
        {/* the ruled scale: hour labels, a baseline, a tick every 15 minutes */}
        <motion.div
          aria-hidden
          className="absolute inset-0"
          initial={enter ? { opacity: 0 } : false}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.35, delay: 0.28 }}
        >
        <div className="absolute inset-x-0 border-t border-border-strong" style={{ top: RULE_Y }} aria-hidden />
        {QUARTERS.map((q) => {
          const hourTick = q % 4 === 0;
          return (
            <span
              key={q}
              aria-hidden
              className={`absolute w-px -translate-y-full ${hourTick ? "h-2.5 bg-border-strong" : "h-1.5 bg-border"}`}
              style={{ left: `${(q / ((DAY_END_H - DAY_START_H) * 4)) * 100}%`, top: RULE_Y }}
            />
          );
        })}
        {HOURS.map((h) => {
          const f = (h - DAY_START_H) / (DAY_END_H - DAY_START_H);
          const nearNow = nowIn && Math.abs(f - nowFrac) < 0.05; // the Now tab sits here
          return (
            <div key={h} className="absolute top-0 h-full" style={{ left: `${f * 100}%` }} aria-hidden>
              <span
                className={`tabular absolute top-0 -translate-x-1/2 text-xs text-text-faint ${h % 2 ? "hidden sm:inline" : ""} ${h === DAY_END_H ? "-translate-x-full" : ""} ${h === DAY_START_H ? "translate-x-0" : ""}`}
                style={{ opacity: nearNow ? 0 : 1 }}
              >
                {String(h).padStart(2, "0")}
              </span>
              <span className="absolute w-px bg-border" style={{ top: RULE_Y, bottom: 0 }} />
            </div>
          );
        })}
        </motion.div>

        {shown.map((c, i) =>
          real ? (
            <RibbonBlock
              key={c.id}
              c={c}
              now={now}
              g={g}
              index={i}
              roving={i === Math.min(rov, shown.length - 1)}
              onRove={setRov}
              open={openId === c.id}
              onOpenChange={(o) => setOpenId(o ? c.id : openId === c.id ? null : openId)}
              onSkip={onSkipClass}
              onRestore={onRestoreClass}
              onMove={onMoveClass}
              enter={enter}
              lane={lanes.get(c.id)}
              day={shown}
            />
          ) : (
            <div key={c.id} className="absolute" style={{ left: g.pct(c.start), width: g.width(c.start, c.end), ...laneBox(lanes.get(c.id) ?? { lane: 0, lanes: 1 }) }} aria-hidden={!hasTimetable || undefined}>
              <BlockFace c={c} now={now} ghost={!hasTimetable} compact={(lanes.get(c.id)?.lanes ?? 1) > 1} />
            </div>
          ),
        )}

        {hasTimetable &&
          pins
            .filter((p) => g.contains(p.at))
            .map((p) => {
              const diamond = (
                <button
                  type="button"
                  aria-label={`${p.title}, due ${formatClock(p.at)}`}
                  className="group absolute z-10 grid size-6 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-pill pointer-coarse:size-11"
                  style={{ left: g.pct(p.at), top: RULE_Y }}
                >
                  <span className="block size-2.5 rotate-45 rounded-[2px] transition-transform group-hover:scale-125" style={{ background: "var(--urgency-now)" }} />
                </button>
              );
              return interactive ? (
                <DeadlinePopover key={p.id} pin={p} onComplete={onCompleteDeadline}>
                  {diamond}
                </DeadlinePopover>
              ) : (
                <span key={p.id} aria-hidden className="absolute z-10 block size-2.5 -translate-x-1/2 -translate-y-1/2 rotate-45 rounded-[2px]" style={{ left: g.pct(p.at), top: RULE_Y, background: "var(--urgency-now)" }} />
              );
            })}

        {nowIn && trackW > 0 && (
          // the Now bookmark: a tab hanging from the top, a hairline down through the day; it springs to each new minute
          <motion.div
            aria-hidden
            className="pointer-events-none absolute left-0 top-0 bottom-0 z-20 w-0"
            initial={false}
            animate={{ x: nowFrac * trackW }}
            transition={allowed ? slide : { duration: 0 }}
          >
            <motion.span
              className="tabular absolute left-0 top-0 -translate-x-1/2 whitespace-nowrap rounded-chip px-1.5 py-0.5 text-[11px] font-medium leading-none"
              style={{ background: "var(--urgency-now)", color: "var(--bg)" }}
              initial={enter ? { opacity: 0, y: -8 } : false}
              animate={{ opacity: 1, y: 0 }}
              transition={{ ...springs.snappy, delay: 0.5 }}
            >
              Now {formatClock(now)}
            </motion.span>
            <span className="absolute -translate-x-1/2 bg-[var(--urgency-now)]" style={{ top: 18, bottom: 0, width: 1 }} />
          </motion.div>
        )}

        {!hasTimetable && (
          <div className="absolute inset-0 flex items-center justify-center pt-6">
            <Link
              href="/schedule"
              className="rounded-pill border border-border-strong bg-surface-2 px-4 py-2 text-sm shadow-elev-2 transition-colors hover:bg-surface-3 pointer-coarse:inline-flex pointer-coarse:min-h-11 pointer-coarse:items-center"
            >
              Build your timetable · 2 min
            </Link>
          </div>
        )}
      </div>
      </div>
    </motion.div>
  );
}

/** Week view: seven compact rows (rolling from today), same 08–20 scale. */
export function WeekGrid({ week, now }: { week: WeekDay[]; now: number }) {
  return (
    <div className="flex flex-col gap-1 border border-border bg-surface-1 p-3" style={{ borderRadius: "var(--radius-card)" }} aria-label="This week's classes">
      {week.map((day) => {
        const g = dayGeometry(day.date);
        return (
          <div key={day.date} className="grid grid-cols-[3.5rem_1fr] items-center gap-3">
            <span className={`tabular text-xs ${day.isToday ? "text-text" : "text-text-faint"}`}>{day.label}</span>
            <div className="relative h-8 rounded-chip bg-surface-2/60">
              {[10, 12, 14, 16, 18].map((h) => (
                <span key={h} className="absolute inset-y-1 w-px bg-border" style={{ left: g.pct(g.at(h)) }} aria-hidden />
              ))}
              {day.classes.map((c) => (
                <div
                  key={c.id}
                  data-subject={c.subjectId}
                  className="absolute inset-y-1 transition-opacity duration-150"
                  style={{ "--tint": c.color, left: g.pct(c.start), width: g.width(c.start, c.end) } as React.CSSProperties}
                  title={`${c.title} · ${formatClock(c.start)}–${formatClock(c.end)}${c.status === "cancelled" ? " · skipped" : c.status === "moved" ? " · moved" : c.status === "extra" ? " · extra" : ""}`}
                >
                  <div
                    className="flex h-full items-center overflow-hidden rounded-[6px] px-2 text-xs"
                    style={{
                      background: `color-mix(in oklab, ${c.color} 18%, var(--surface-3))`,
                      borderLeft: c.status === "cancelled" ? undefined : `2px solid ${c.color}`,
                      border: c.status === "cancelled" ? "1px dashed var(--border-strong)" : undefined,
                      opacity: c.status === "cancelled" ? 0.5 : day.isToday && c.end <= now ? 0.45 : 1,
                    }}
                  >
                    <span className={`truncate ${c.status === "cancelled" ? "line-through" : ""}`}>{c.title}</span>
                  </div>
                </div>
              ))}
              {day.isToday && g.contains(now) && (
                <span className="absolute inset-y-0 w-px" style={{ left: g.pct(now), background: "var(--urgency-now)" }} aria-hidden />
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
