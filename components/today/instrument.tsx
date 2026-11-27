"use client";

import { differenceInCalendarDays, format } from "date-fns";
import { animate, motion, useMotionValue } from "motion/react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { RollingNumber } from "@/components/motion/rolling-number";
import { springs, tweens } from "@/lib/motion";
import { usePrefs } from "@/lib/prefs";
import { formatClock } from "@/lib/schedule/format";
import { solarTimes } from "@/lib/sun/solar";
import { useSubjectFocusProps } from "@/lib/today/focus";
import { useMotionAllowed } from "@/lib/use-motion-allowed";
import type { RailExam, StripClass } from "@/lib/today/model";
import { angleOf, arc, point } from "@/lib/today/instrument-geometry";
import { ClassPopover, type MoveClass } from "./ribbon-popover";

/**
 * The Instrument: today as a 24-hour ring, read like the sky. Noon is at the top and midnight
 * at the bottom, so the sun climbs up the left side in the morning and sets down the right.
 *
 *   r 180  the sky band: day, twilight and night, from the same solar maths as the Auto theme
 *   r 168  hour ticks (long every 3 h), labels at 00 · 06 · 12 · 18
 *   r 126  today's classes, as subject-coloured arcs (buttons: the Ribbon's popover)
 *   r 108  deadlines due today (diamonds)
 *   r 96   the nearest exam: a thin arc that shrinks as the exam nears (full = 14 days away)
 *   centre what's next, the time, and the exam's days count (HTML over the SVG)
 *
 * Motion (PLAN_V2 §3.2): once per session the ticks draw in, the class arcs follow, the sun
 * sweeps round from midnight to now while the clock rolls up from 00:00, then everything is
 * still. Afterwards the sun moves once a minute on the `settle` spring. Nothing loops.
 */

const V = 400;
const C = V / 2; // must match the centre in lib/today/instrument-geometry.ts
const R_SKY = 180;
const R_CLASS = 126;
const R_PIN = 108;
const R_EXAM = 96;
const EXAM_SPAN_MS = 14 * 86_400_000;
/** the 24 hour ticks as one path, starting at midnight (bottom) and going round clockwise */
const TICKS = Array.from({ length: 24 }, (_, h) => {
  const a = 180 + h * 15;
  const [x0, y0] = point(a, 167);
  const [x1, y1] = point(a, h % 3 === 0 ? 157 : 162);
  return `M${x0.toFixed(2)} ${y0.toFixed(2)}L${x1.toFixed(2)} ${y1.toFixed(2)}`;
}).join("");
const MINUTE = 60_000;

function ClassArc({
  c,
  now,
  enter,
  order,
  interactive,
  open,
  onOpenChange,
  onSkip,
  onRestore,
  onMove,
  day,
}: {
  c: StripClass;
  now: number;
  enter: boolean;
  order: number;
  interactive: boolean;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSkip: (slotId: string, date: string) => void;
  onRestore: (exceptionId: string) => void;
  onMove?: MoveClass;
  day: StripClass[];
}) {
  const focus = useSubjectFocusProps(c.subjectId, "dial");
  const a0 = angleOf(c.start, now);
  const a1 = Math.max(angleOf(c.end, now), a0 + 2);
  const skipped = c.status === "cancelled";
  const past = !skipped && c.end <= now;
  const current = !skipped && c.start <= now && now < c.end;
  const d = arc(a0, a1, R_CLASS);
  const delay = 0.32 + Math.min(order, 8) * 0.04;
  const draw = enter
    ? skipped
      ? { initial: { opacity: 0 }, animate: { opacity: 1 }, transition: { delay } }
      : { initial: { pathLength: 0 }, animate: { pathLength: 1 }, transition: { ...tweens.ink, delay } }
    : {};
  const style = {
    fill: "none",
    stroke: c.color,
    strokeWidth: 16,
    strokeLinecap: "butt" as const,
    strokeDasharray: skipped ? "2 5" : undefined,
    strokeOpacity: skipped ? 0.45 : past ? 0.4 : current ? 0.35 : 0.9,
  };
  return (
    <g data-subject={c.subjectId} style={{ "--tint": c.color } as React.CSSProperties} className="transition-opacity duration-150" {...focus}>
      {interactive ? (
        <ClassPopover cls={c} open={open} onOpenChange={onOpenChange} onSkip={onSkip} onRestore={onRestore} onMove={onMove} day={day}>
          <motion.path
            d={d}
            {...draw}
            role="button"
            tabIndex={0}
            aria-label={`${c.title}, ${formatClock(c.start)} to ${formatClock(c.end)}${skipped ? ", skipped" : c.status === "moved" ? ", moved" : c.status === "extra" ? ", extra class" : ""}`}
            {...style}
            className="cursor-pointer outline-none transition-[stroke-width] focus-visible:[stroke-width:21] hover:[stroke-width:20]"
          />
        </ClassPopover>
      ) : (
        <motion.path d={d} aria-hidden {...draw} {...style} />
      )}
      {current && (
        // the part of this class already gone, in full colour
        <motion.path
          d={arc(a0, Math.min(Math.max(angleOf(now, now), a0), a1), R_CLASS)}
          fill="none"
          stroke={c.color}
          strokeWidth={16}
          pointerEvents="none"
          initial={enter ? { opacity: 0 } : false}
          animate={{ opacity: 1 }}
          transition={{ delay: delay + 0.4 }}
        />
      )}
    </g>
  );
}

/** The clock in the centre: rolls up from 00:00 to now on the entrance, then a digit at a time. */
function CentreClock({ now, enter }: { now: number; enter: boolean }) {
  const d = new Date(now);
  const [rolled, setRolled] = useState(!enter);
  useEffect(() => {
    if (!enter) return;
    const id = setTimeout(() => setRolled(true), 250); // shows 00:00, then rolls up with the sun's sweep
    return () => clearTimeout(id);
  }, [enter]);
  return (
    <>
      <span className="sr-only">It&apos;s {formatClock(now)}</span>
      <span aria-hidden className="flex items-baseline justify-center font-display leading-none text-text" style={{ fontSize: "12cqw", fontWeight: 400 }}>
        <RollingNumber value={rolled ? d.getHours() : 0} minDigits={2} mono={false} fixedWidth />
        <span className="mx-[0.02em] -translate-y-[0.06em] text-text-faint">:</span>
        <RollingNumber value={rolled ? d.getMinutes() : 0} minDigits={2} mono={false} fixedWidth />
      </span>
    </>
  );
}

export function Instrument({
  now,
  classes,
  pins,
  exam,
  hasTimetable,
  onSkip,
  onRestore,
  onMove,
  interactive = true,
  enter = false,
  readOnlyDay,
  className = "",
}: {
  now: number;
  /** another day, read-only (`?date=`): the day's arcs with no sun, no clock, and a date in the centre */
  readOnlyDay?: boolean;
  classes: StripClass[];
  pins: { id: string; title: string; at: number }[];
  /** the nearest upcoming exam, if any */
  exam?: RailExam;
  hasTimetable: boolean;
  onSkip: (slotId: string, date: string) => void;
  onRestore: (exceptionId: string) => void;
  onMove?: MoveClass;
  /** false in onboarding's hand-off: the same picture, no popovers */
  interactive?: boolean;
  /** play the entrance (once per session; never under reduced motion) */
  enter?: boolean;
  className?: string;
}) {
  const [openId, setOpenId] = useState<string | null>(null);
  const location = usePrefs((s) => s.location);
  const sun = solarTimes(now, location?.lat ?? null, location?.lon ?? null);
  const minute = Math.floor(now / MINUTE) * MINUTE;
  const nowAngle = angleOf(minute, now);
  const sunUp = now >= sun.rise && now < sun.set;

  // the sun marker rides a rotating group: transform only. The entrance sweeps it round from
  // midnight; after that it settles to each new minute.
  const rotate = useMotionValue(enter ? 180 : nowAngle);
  const swept = useRef(!enter);
  const allowed = useMotionAllowed();
  useEffect(() => {
    // reduced motion: no travel, the sun just is where it should be. Past midnight the angle
    // wraps (540° → 180°): jump rather than spin backwards round the dial.
    if (!allowed || (swept.current && Math.abs(nowAngle - rotate.get()) > 90)) return void rotate.set(nowAngle);
    const a = animate(rotate, nowAngle, swept.current ? springs.settle : { type: "spring", stiffness: 55, damping: 17, mass: 1, delay: 0.25 });
    void a.then(() => (swept.current = true));
    return () => a.stop();
  }, [nowAngle, rotate, allowed]);

  const next = classes.find((c) => c.status !== "cancelled" && c.end > now);
  const label = readOnlyDay ? (hasTimetable ? `${classes.filter((c) => c.status !== "cancelled").length || "No"} ${classes.filter((c) => c.status !== "cancelled").length === 1 ? "class" : "classes"}` : "Day") : !hasTimetable ? "Today" : next ? (next.start <= now ? `Class till ${formatClock(next.end)}` : `Next ${formatClock(next.start)}`) : "Classes done";
  const examLeft = exam ? Math.max(0, exam.at - now) : 0;
  // calendar days, as in the summary line above ("Thermodynamics exam in 3 days")
  const examDays = exam ? differenceInCalendarDays(exam.at, now) : 0;
  const examFrac = exam ? Math.min(1, examLeft / EXAM_SPAN_MS) : 0;

  const aRise = angleOf(sun.rise, now);
  const aSet = angleOf(sun.set, now);
  const aDawn = angleOf(sun.dawn, now);
  const aDusk = angleOf(sun.dusk, now);
  const fade = (delay: number) => (enter ? { initial: { opacity: 0 }, animate: { opacity: 1 }, transition: { duration: 0.4, delay } } : {});

  return (
    <figure className={`relative [container-type:inline-size] ${className}`} aria-label={readOnlyDay ? `${format(now, "EEEE d MMMM")} as a 24-hour dial` : "Today as a 24-hour dial"}>
      <svg viewBox={`0 0 ${V} ${V}`} className="block h-auto w-full overflow-visible" role="group">
        {/* the sky: day, twilight, night */}
        <motion.g aria-hidden {...fade(0)}>
          <circle cx={C} cy={C} r={R_SKY} fill="none" stroke="color-mix(in oklab, var(--urgency-near) 22%, var(--bg))" strokeWidth={9} />
          <path d={arc(aSet, aRise, R_SKY)} fill="none" stroke="color-mix(in oklab, var(--text) 8%, var(--bg))" strokeWidth={9} />
          <path d={arc(aDusk, aDawn, R_SKY)} fill="none" stroke="color-mix(in oklab, var(--text) 14%, var(--bg))" strokeWidth={9} />
        </motion.g>

        {/* hour ticks, longer every 3 h: one path, so drawing it on reveals them in order round the dial */}
        <motion.path
          d={TICKS}
          aria-hidden
          fill="none"
          stroke="var(--border-strong)"
          strokeWidth={1.25}
          initial={enter ? { pathLength: 0 } : false}
          animate={{ pathLength: 1 }}
          transition={{ duration: 0.6, ease: "linear", delay: 0.05 }}
        />
        <motion.g aria-hidden fill="var(--text-faint)" fontSize={15} fontFamily="var(--font-mono)" textAnchor="middle" {...fade(0.2)}>
          {[0, 6, 12, 18].map((h) => {
            const [lx, ly] = point(180 + h * 15, 146);
            return (
              <text key={h} x={lx} y={ly + 4.5}>
                {String(h).padStart(2, "0")}
              </text>
            );
          })}
        </motion.g>

        {!hasTimetable && <path d={arc(270, 450, R_CLASS)} fill="none" stroke="var(--border-strong)" strokeWidth={16} strokeDasharray="1 8" strokeLinecap="round" opacity={0.7} />}

        {hasTimetable &&
          classes.map((c, i) => (
            <ClassArc
              key={c.id}
              day={classes}
              c={c}
              now={now}
              enter={enter}
              order={i}
              interactive={interactive}
              open={openId === c.id}
              onOpenChange={(o) => setOpenId(o ? c.id : openId === c.id ? null : openId)}
              onSkip={onSkip}
              onRestore={onRestore}
              onMove={onMove}
            />
          ))}

        <motion.g {...fade(0.6)}>
          {pins.map((p) => {
            const [px, py] = point(angleOf(p.at, now), R_PIN);
            return (
              <g key={p.id} transform={`translate(${px.toFixed(2)} ${py.toFixed(2)}) rotate(45)`}>
                <title>{`${p.title} · due ${formatClock(p.at)}`}</title>
                <rect x={-4.5} y={-4.5} width={9} height={9} rx={1.5} fill="var(--urgency-now)" />
              </g>
            );
          })}
        </motion.g>

        {/* the nearest exam: shrinks toward the top as it nears */}
        <circle cx={C} cy={C} r={R_EXAM} fill="none" stroke="var(--border)" strokeWidth={2} aria-hidden />
        {exam && (
          <g transform={`rotate(-90 ${C} ${C})`} aria-hidden>
            <motion.circle
              cx={C}
              cy={C}
              r={R_EXAM}
              fill="none"
              stroke={exam.color}
              strokeWidth={3.5}
              strokeLinecap="round"
              initial={enter ? { pathLength: 0 } : false}
              animate={{ pathLength: Math.max(examFrac, 0.004) }}
              transition={enter ? { ...tweens.ink, delay: 0.55 } : tweens.ink}
            />
          </g>
        )}

        {/* the sun (or the moon), at the real time; another day has none */}
        {!readOnlyDay && <motion.g style={{ rotate }} aria-hidden {...fade(0.15)}>
          <circle cx={C} cy={C} r={C} fill="none" stroke="none" />
          {sunUp ? (
            <g data-sun-origin="" data-body="sun">
              <circle cx={C} cy={C - R_SKY} r={11} fill="var(--bg)" stroke="var(--urgency-near)" strokeWidth={2} />
              <circle cx={C} cy={C - R_SKY} r={5.5} fill="var(--urgency-near)" />
            </g>
          ) : (
            <g data-sun-origin="" data-body="moon">
              <circle cx={C} cy={C - R_SKY} r={10} fill="var(--text-muted)" />
              <circle cx={C + 4.5} cy={C - R_SKY - 3} r={8.5} fill="color-mix(in oklab, var(--text) 16%, var(--bg))" />
            </g>
          )}
        </motion.g>}
      </svg>

      {/* the centre: what's next, the time, the exam */}
      <div className="pointer-events-none absolute inset-[30%] flex flex-col items-center justify-center gap-[1.8cqw] text-center">
        <motion.span className="max-w-full truncate font-mono uppercase text-text-faint" style={{ fontSize: "max(9px, 2.7cqw)", letterSpacing: "0.14em" }} {...fade(0.1)}>
          {label}
        </motion.span>
        {readOnlyDay ? (
          <span className="font-display leading-none text-text" style={{ fontSize: "10cqw", fontWeight: 400 }} data-dial-date>{format(now, "EEE d")}</span>
        ) : (
          <CentreClock now={now} enter={enter} />
        )}
        {exam ? (
          <motion.span className="tabular whitespace-nowrap text-text-muted" style={{ fontSize: "max(10.5px, 3.1cqw)" }} {...fade(0.6)} title={`${exam.title} · ${exam.subject}`}>
            {examDays <= 0 ? (
              <span className="text-text">Exam today</span>
            ) : examDays === 1 ? (
              <span className="text-text">Exam tomorrow</span>
            ) : (
              <>
                Exam in{" "}
                <span className="text-text">
                  <RollingNumber value={examDays} /> days
                </span>
              </>
            )}
          </motion.span>
        ) : (
          <span className="text-text-faint" style={{ fontSize: "max(10.5px, 3.1cqw)" }}>No exams ahead</span>
        )}
      </div>

      {!hasTimetable && (
        <figcaption className="mt-2 text-center text-sm">
          <Link href="/schedule" className="text-text-muted underline-offset-4 hover:text-text hover:underline pointer-coarse:inline-flex pointer-coarse:min-h-11 pointer-coarse:items-center">
            Build your week →
          </Link>
        </figcaption>
      )}
    </figure>
  );
}
