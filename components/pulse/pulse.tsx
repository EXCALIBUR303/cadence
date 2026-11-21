"use client";

import { AnimatePresence, motion } from "motion/react";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { contextForPath } from "@/lib/reminders/context";
import { formatClock } from "@/lib/schedule/format";
import { pulseState, type PresentedEvent, type ReminderTarget } from "@/lib/schedule/reminders";
import { useTransition } from "@/lib/use-transition";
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
  const spring = useTransition("smooth");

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
        <motion.button
          layout
          type="button"
          data-pulse
          aria-label={label}
          aria-expanded={glanceOpen || !!nudge}
          onClick={() => setPinned((p) => !p)}
          transition={spring}
          className="flex max-w-full items-center gap-2.5 whitespace-nowrap border border-border-strong px-4 py-2 text-sm"
          style={{
            borderRadius: 999,
            background: "color-mix(in oklab, var(--surface-3) 82%, transparent)",
            backdropFilter: "blur(var(--blur-l3))",
            boxShadow: "var(--shadow-l2)",
          }}
        >
          <Ring color={color} fraction={ring ? ring.ringFraction : 1} idle={!next} />
          {!ready ? (
            <span className="text-text-faint">…</span>
          ) : next ? (
            <>
              <span className="max-w-[12rem] truncate font-medium sm:max-w-[16rem]">{next.title}</span>
              <span className="inline-flex shrink-0 items-baseline gap-1.5 text-text-muted">
                <span aria-hidden>·</span>
                <Until target={next.at} now={now} />
              </span>
            </>
          ) : current ? (
            <span className="text-text-muted">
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
        </motion.button>

        <AnimatePresence>
          {(nudge || glanceOpen) && (
            <div className="absolute left-1/2 top-full z-40 w-[min(24rem,92vw)] -translate-x-1/2 pt-2">
              <motion.div
                key={nudge ? "nudge" : "glance"}
                role={nudge ? "status" : undefined}
                aria-live={nudge ? "polite" : undefined}
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4, transition: { duration: 0.12 } }}
                transition={spring}
                className="overflow-hidden rounded-card border border-border-strong shadow-elev-3"
                style={{
                  background: "color-mix(in oklab, var(--surface-3) 90%, transparent)",
                  backdropFilter: "blur(var(--blur-l3))",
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
    <div className="flex flex-col gap-1 p-2">
      {rows.length === 0 ? (
        <p className="px-3 py-2 text-sm text-text-muted">Nothing scheduled. Enjoy the quiet.</p>
      ) : (
        rows.map((t) => (
          <div key={t.id} className="flex items-center justify-between gap-6 rounded-chip px-3 py-2 text-sm">
            <span className="flex min-w-0 items-center gap-2.5">
              <span className="size-2 shrink-0 rounded-pill" style={{ background: targetColor(t, subjects, now) }} />
              <span className="truncate">{t.title}</span>
              <span className="shrink-0 text-xs text-text-faint">{kindLabel(t.kind)}</span>
            </span>
            <span className="shrink-0 text-text-muted">
              <span className="mr-2 text-xs text-text-faint">{formatClock(t.at)}</span>
              <Until target={t.at} now={now} />
            </span>
          </div>
        ))
      )}
      {overdue > 0 && (
        <p className="px-3 pt-1 text-xs" style={{ color: "var(--urgency-now)" }}>
          {overdue} overdue
        </p>
      )}
      {heldBack > 0 && <p className="px-3 pt-1 text-xs text-text-faint">{heldBack} held back until your break</p>}
    </div>
  );
}
