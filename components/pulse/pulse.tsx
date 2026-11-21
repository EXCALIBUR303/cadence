"use client";

import { AnimatePresence, motion } from "motion/react";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { contextForPath } from "@/lib/reminders/context";
import { formatClock } from "@/lib/schedule/format";
import { pulseState, type PresentedEvent, type ReminderTarget } from "@/lib/schedule/reminders";
import { PANEL_MS, exitAfter } from "@/lib/motion";
import { useMotionAllowed } from "@/lib/use-motion-allowed";
import { useTransition } from "@/lib/use-transition";
import { StaggerItem, StaggerList } from "@/components/motion/stagger";
import { InterruptSheet } from "./interrupt-sheet";
import { Until, kindLabel, targetColor, untilLabel } from "./pulse-parts";
import { useReminderFeed } from "./reminder-provider";

/** How long an auto-nudge stays open (blueprint §B4: 6 seconds). */
export const NUDGE_MS = 6000;

/**
 * The Pulse — one capsule at the top of every screen that always knows what's next.
 *   ambient:  capsule shows next item + time, ring depletes over the final hour
 *   glance:   hover / focus / tap expands to the next three items
 *   nudge:    auto-expands for 6s with one line + actions, then retracts
 *   interrupt: centred sheet (exam morning, deadline ≤30 min, custom alarm)
 */
export function Pulse() {
  const feed = useReminderFeed();
  const { now, ready, hasSemester, evaluation, subjects, show, queued, deliver, snooze, skipClass, completeDeadline } = feed;

  const [hover, setHover] = useState(false);
  const [focusWithin, setFocusWithin] = useState(false);
  const [pinned, setPinned] = useState(false);
  const spring = useTransition("panel");
  const allowed = useMotionAllowed();

  // Study Mode shows nudges in its notes pane (blueprint §D2); this Pulse only keeps interrupts there.
  const inStudy = contextForPath(usePathname()) === "study";
  const active = show[0];
  const interrupt = inStudy
    ? show.find((e) => e.presentedLevel === "interrupt")
    : active?.presentedLevel === "interrupt"
      ? active
      : undefined;
  const nudge = active?.presentedLevel === "nudge" && !inStudy ? active : undefined;
  const paused = hover || focusWithin;

  // ---- nudge lifecycle: open → 6s → retract (paused while hovered/focused)
  const nudgeRef = useRef<PresentedEvent | undefined>(undefined);
  useEffect(() => {
    nudgeRef.current = nudge;
  });
  const nudgeKey = nudge?.key;
  useEffect(() => {
    if (!nudgeKey || paused) return;
    const id = setTimeout(() => {
      if (nudgeRef.current) deliver([nudgeRef.current]);
    }, NUDGE_MS);
    return () => clearTimeout(id);
  }, [nudgeKey, paused, deliver]);

  const next = evaluation.nextUp;
  const current = evaluation.current;
  const glanceOpen = (paused || pinned) && !nudge;

  const color = next ? targetColor(next, subjects, now) : "var(--text-faint)";
  const ring = pulseState(next, now);

  const label = !ready
    ? "Loading schedule"
    : next
      ? `${next.title} ${untilLabel(next.at, now)}${queued.length > 0 ? ` +${queued.length}` : ""}. Next up. Show upcoming.`
      : current
        ? `${current.title} · in class.`
        : `${hasSemester ? "All clear" : "No schedule yet"}. Nothing coming up.`;

  return (
    <>
      <div
        className="relative flex justify-center"
        onMouseEnter={() => setHover(true)}
        onMouseLeave={() => {
          setHover(false);
          setPinned(false);
        }}
        onFocus={() => setFocusWithin(true)}
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget)) setFocusWithin(false);
        }}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            setPinned(false);
            if (nudge) deliver([nudge]);
          }
        }}
      >
        {/* No `layout` here: the capsule's width just changes. Animating it made Motion measure the
            header every frame while the digits rolled (MotionScore "frame thrashing"). */}
        <button
          type="button"
          data-pulse
          aria-label={label}
          aria-expanded={glanceOpen || !!nudge}
          onClick={() => setPinned((p) => !p)}
          className="flex max-w-full items-center gap-1.5 whitespace-nowrap border border-border-strong px-2.5 py-1.5 text-sm sm:gap-2 sm:px-3 md:gap-2.5 md:px-4 md:py-2"
          style={{
            borderRadius: 999,
            background: "var(--surface-3)",
            boxShadow: "var(--shadow-l2)",
          }}
        >
          <Ring color={color} fraction={ring ? ring.ringFraction : 1} idle={!next} />
          {!ready ? (
            <span className="text-text-faint">…</span>
          ) : next ? (
            <>
              {/* phones: ring + time only (the name is in the label, and one tap away in the panel) */}
              <span className="hidden min-w-0 max-w-[16rem] truncate font-medium sm:block">{next.title}</span>
              <span className="inline-flex shrink-0 items-baseline gap-1.5 text-text-muted">
                <span aria-hidden className="hidden md:inline">·</span>
                <Until target={next.at} now={now} fixed />
              </span>
            </>
          ) : current ? (
            <span className="min-w-0 truncate text-text-muted">
              <span className="font-medium text-text">{current.title}</span> · in class
            </span>
          ) : (
            <span className="text-text-muted">{hasSemester ? "All clear" : "No schedule yet"}</span>
          )}
          {queued.length > 0 && (
            <span className="tabular rounded-pill bg-accent-soft px-1.5 text-xs text-accent" aria-label={`${queued.length} held back`}>
              +{queued.length}
            </span>
          )}
        </button>

        <AnimatePresence>
          {(nudge || glanceOpen) && (
            <div className="fixed inset-x-3 top-[3.75rem] z-40 md:absolute md:inset-x-auto md:left-1/2 md:top-full md:w-[min(24rem,92vw)] md:-translate-x-1/2 md:pt-2">
              <motion.div
                key={nudge ? "nudge" : "glance"}
                role={nudge ? "status" : undefined}
                aria-live={nudge ? "polite" : undefined}
                // a popover: it grows out of the capsule above it (PLAN_V2_MOTION §3)
                initial={{ opacity: 0, scale: allowed ? 0.96 : 1 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={allowed ? { opacity: 0, scale: 0.98, transition: exitAfter(PANEL_MS) } : { opacity: 0, transition: { duration: 0.08 } }}
                transition={spring}
                className="overflow-hidden rounded-card border border-border-strong shadow-elev-3"
                style={{
                  background: "var(--surface-3)",
                  transformOrigin: "50% 0%",
                }}
              >
                {nudge ? (
                  <NudgeBody
                    event={nudge}
                    now={now}
                    color={targetColor(nudge.target, subjects, now)}
                    onDismiss={() => deliver([nudge])}
                    onSnooze={() => void snooze(nudge)}
                    onSkip={() => void skipClass(nudge).then(() => deliver([nudge]))}
                    onDone={() => void completeDeadline(nudge).then(() => deliver([nudge]))}
                  />
                ) : (
                  <GlanceBody
                    targets={evaluation.targets}
                    overdue={evaluation.overdue.length}
                    now={now}
                    subjects={subjects}
                    heldBack={queued.length}
                  />
                )}
              </motion.div>
            </div>
          )}
        </AnimatePresence>
      </div>

      <InterruptSheet
        event={interrupt}
        now={now}
        onDismiss={(e) => deliver([e])}
        onSnooze={(e) => void snooze(e)}
        onComplete={(e) => void completeDeadline(e).then(() => deliver([e]))}
      />
    </>
  );
}

/* ------------------------------------------------------------------ pieces */

export function Ring({ color, fraction, idle }: { color: string; fraction: number; idle?: boolean }) {
  const spring = useTransition("smooth");
  return (
    <span className="relative inline-flex size-5 shrink-0 items-center justify-center" aria-hidden>
      <svg className="absolute inset-0" viewBox="0 0 20 20">
        <circle cx="10" cy="10" r="8.5" fill="none" stroke="var(--border-strong)" strokeWidth="1.5" />
        {!idle && (
          <motion.circle
            cx="10"
            cy="10"
            r="8.5"
            fill="none"
            stroke={color}
            strokeWidth="1.5"
            strokeLinecap="round"
            transform="rotate(-90 10 10)"
            initial={false}
            animate={{ pathLength: fraction }}
            transition={spring}
          />
        )}
      </svg>
      <span className="size-2.5 rounded-pill" style={{ background: color, opacity: idle ? 0.5 : 1 }} />
    </span>
  );
}

const pill =
  "rounded-pill border border-border-strong px-3 py-1 text-xs text-text-muted transition-colors hover:bg-surface-2 hover:text-text active:scale-[0.97]";

export function NudgeBody({
  event,
  now,
  color,
  onDismiss,
  onSnooze,
  onSkip,
  onDone,
}: {
  event: PresentedEvent;
  now: number;
  color: string;
  onDismiss: () => void;
  onSnooze: () => void;
  onSkip: () => void;
  onDone: () => void;
}) {
  const t = event.target;
  return (
    <div className="flex flex-col gap-3 p-4">
      <div className="flex items-start gap-3">
        <span className="mt-1.5 size-2 shrink-0 rounded-pill" style={{ background: color }} />
        <p className="text-sm leading-snug">
          <span className="font-medium">{t.title}</span>{" "}
          {t.kind === "class" ? "starts in" : t.kind === "deadline" ? "is due in" : t.kind === "exam" ? "starts in" : "in"}{" "}
          <Until target={t.at} now={now} className="font-medium" />
          {t.detail ? <span className="text-text-muted"> — {t.detail}</span> : null}
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        {t.kind === "deadline" && (
          <button type="button" className={`${pill} !border-transparent !bg-accent !text-accent-fg`} onClick={onDone}>
            Mark done
          </button>
        )}
        <button type="button" className={pill} onClick={onSnooze}>
          Snooze 10m
        </button>
        {t.kind === "class" && (
          <button type="button" className={pill} onClick={onSkip}>
            Skipping
          </button>
        )}
        <button type="button" className={`${pill} ml-auto`} onClick={onDismiss} aria-label="Dismiss">
          Dismiss
        </button>
      </div>
    </div>
  );
}

export function GlanceBody({
  targets,
  overdue,
  now,
  subjects,
  heldBack,
}: {
  targets: ReminderTarget[];
  overdue: number;
  now: number;
  subjects: Parameters<typeof targetColor>[1];
  heldBack: number;
}) {
  // next three, plus the nearest exam if it isn't already among them
  const top = targets.slice(0, 3);
  const exam = targets.find((t) => t.kind === "exam");
  const rows = exam && !top.includes(exam) ? [...top, exam] : top;

  return (
    <StaggerList className="flex flex-col gap-1 p-2">
      {rows.length === 0 ? (
        <p className="px-3 py-2 text-sm text-text-muted">Nothing scheduled. Enjoy the quiet.</p>
      ) : (
        rows.map((t, i) => (
          <StaggerItem key={t.id} index={i} className="flex items-center justify-between gap-6 rounded-chip px-3 py-2 text-sm">
            <span className="flex min-w-0 items-center gap-2.5">
              <span className="size-2 shrink-0 rounded-pill" style={{ background: targetColor(t, subjects, now) }} />
              <span className="truncate">{t.title}</span>
              <span className="shrink-0 text-xs text-text-faint">{kindLabel(t.kind)}</span>
            </span>
            <span className="shrink-0 text-text-muted">
              <span className="mr-2 text-xs text-text-faint">{formatClock(t.at)}</span>
              <Until target={t.at} now={now} />
            </span>
          </StaggerItem>
        ))
      )}
      {overdue > 0 && (
        <p className="px-3 pt-1 text-xs" style={{ color: "var(--urgency-now)" }}>
          {overdue} overdue
        </p>
      )}
      {heldBack > 0 && <p className="px-3 pt-1 text-xs text-text-faint">{heldBack} held back until your break</p>}
    </StaggerList>
  );
}
