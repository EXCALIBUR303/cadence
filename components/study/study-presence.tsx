"use client";

import { motion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { GlanceBody, NUDGE_MS, NudgeBody, Ring } from "@/components/pulse/pulse";
import { targetColor, untilLabel } from "@/components/pulse/pulse-parts";
import { useReminderFeed } from "@/components/pulse/reminder-provider";
import { useFocus } from "@/lib/focus";
import { pulseState, type PresentedEvent } from "@/lib/schedule/reminders";
import { useTransition } from "@/lib/use-transition";

/**
 * Study Mode's Pulse: a 10px dot with a depleting ring at the top-right of the bar.
 * Hover or focus expands it to the Glance (next three items + nearest exam).
 */
export function PulseDot({ onOpenChange }: { onOpenChange?: (open: boolean) => void }) {
  const { now, ready, evaluation, subjects, queued } = useReminderFeed();
  const [open, setOpen] = useState(false);
  const next = evaluation.nextUp;
  const color = next ? targetColor(next, subjects, now) : "var(--text-faint)";
  const ring = pulseState(next, now);
  const spring = useTransition("smooth");

  const set = (v: boolean) => {
    setOpen(v);
    onOpenChange?.(v);
  };

  return (
    <div
      className="relative"
      onMouseEnter={() => set(true)}
      onMouseLeave={() => set(false)}
      onFocus={() => set(true)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) set(false);
      }}
      onKeyDown={(e) => e.key === "Escape" && set(false)}
    >
      <button
        type="button"
        aria-expanded={open}
        aria-label={!ready ? "Loading schedule" : next ? `Next: ${next.title} in ${untilLabel(next.at, now)}` : "Nothing coming up"}
        onClick={() => set(!open)}
        className="grid size-9 place-items-center rounded-pill hover:bg-surface-2"
      >
        <Ring color={color} fraction={ring ? ring.ringFraction : 1} idle={!next} />
      </button>
      {open && (
        <div className="absolute right-0 top-full z-40 w-[min(22rem,90vw)] pt-2">
          <motion.div
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            transition={spring}
            className="overflow-hidden rounded-card border border-border-strong bg-surface-3 shadow-elev-3"
          >
            <GlanceBody targets={evaluation.targets} overdue={evaluation.overdue.length} now={now} subjects={subjects} heldBack={queued.length} />
          </motion.div>
        </div>
      )}
    </div>
  );
}

/**
 * Nudges in Study Mode drop from the top edge of the notes pane, never over the PDF
 * (blueprint §D2). A running focus block holds them back; when the break starts the
 * held ones arrive here under "N updates while you focused".
 */
export function StudyNudge({ placement, top }: { placement: "notes" | "edge"; /** px below the top bar */ top: number }) {
  const feed = useReminderFeed();
  const { now, show, subjects, deliver, snooze, skipClass, completeDeadline } = feed;
  const focusing = useFocus((s) => s.active);
  const [hover, setHover] = useState(false);
  const spring = useTransition("smooth");

  // remember how many were held when the focus block ended
  const [heldOnBreak, setHeldOnBreak] = useState(0);
  const wasFocusing = useRef(focusing);
  const queuedCount = feed.queued.length;
  const queuedRef = useRef(queuedCount);
  useEffect(() => {
    if (focusing) queuedRef.current = queuedCount;
  });
  useEffect(() => {
    if (wasFocusing.current && !focusing && queuedRef.current > 0) {
      const n = queuedRef.current;
      queueMicrotask(() => setHeldOnBreak(n));
    }
    wasFocusing.current = focusing;
  }, [focusing]);

  const nudge = show.find((e) => e.presentedLevel === "nudge");
  const nudgeRef = useRef<PresentedEvent | undefined>(undefined);
  useEffect(() => {
    nudgeRef.current = nudge;
  });
  const key = nudge?.key;
  useEffect(() => {
    if (!key || hover) return;
    const id = setTimeout(() => {
      if (nudgeRef.current) deliver([nudgeRef.current]);
    }, NUDGE_MS);
    return () => clearTimeout(id);
  }, [key, hover, deliver]);
  useEffect(() => {
    if (key || heldOnBreak === 0) return;
    // the backlog is done: drop the caption
    const id = setTimeout(() => setHeldOnBreak(0), 0);
    return () => clearTimeout(id);
  }, [key, heldOnBreak]);

  if (!nudge) return null;
  return (
    // In the notes pane: centred along its top edge. With the notes hidden (PDF only):
    // a narrow card at the window's right edge, the furthest point from the text column.
    <div
      className={`pointer-events-none absolute z-20 flex px-4 ${placement === "notes" ? "inset-x-0 justify-center" : "right-0 w-[min(24rem,100%)] justify-end"}`}
      style={{ top }}
    >
      <motion.div
        key={nudge.key}
        role="status"
        aria-live="polite"
        initial={{ opacity: 0, y: -12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={spring}
        onMouseEnter={() => setHover(true)}
        onMouseLeave={() => setHover(false)}
        onFocus={() => setHover(true)}
        onBlur={() => setHover(false)}
        className="pointer-events-auto w-full max-w-md overflow-hidden rounded-card border border-border-strong bg-surface-3 shadow-elev-3"
      >
        {heldOnBreak > 0 && (
          <p className="border-b border-border px-4 py-2 font-mono text-xs uppercase tracking-widest text-text-faint">
            {heldOnBreak === 1 ? "1 update while you focused" : `${heldOnBreak} updates while you focused`}
          </p>
        )}
        <NudgeBody
          event={nudge}
          now={now}
          color={targetColor(nudge.target, subjects, now)}
          onDismiss={() => deliver([nudge])}
          onSnooze={() => void snooze(nudge)}
          onSkip={() => void skipClass(nudge).then(() => deliver([nudge]))}
          onDone={() => void completeDeadline(nudge).then(() => deliver([nudge]))}
        />
      </motion.div>
    </div>
  );
}
