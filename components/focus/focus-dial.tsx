"use client";

import { motion } from "motion/react";
import { RollingNumber } from "@/components/motion/rolling-number";
import { BREAK_MIN, FOCUS_MIN, formatTimer, remainingMs, type FocusTimer } from "@/lib/study/focus-timer";
import { tweens } from "@/lib/motion";
import { useMotionAllowed } from "@/lib/use-motion-allowed";

const R = 132;
const C = 2 * Math.PI * R;

/**
 * The focus dial: one arc that shrinks as the block runs (25 minutes full, nothing at the end), the
 * time in the middle in `.type-figure` with rolling digits. There is no ambient motion: the arc is
 * redrawn once a second with no tween, and with reduced motion only the numbers change. When a block
 * closes, an ink check draws (700 ms) over a full ring.
 */
export function FocusDial({ timer, now, closed, className = "" }: { timer: FocusTimer; now: number; closed: boolean; className?: string }) {
  const allowed = useMotionAllowed();
  const ms = remainingMs(timer, now);
  const total = (timer.phase === "break" ? BREAK_MIN : FOCUS_MIN) * 60_000;
  const left = Math.min(1, Math.max(0, ms / total));
  const secs = Math.ceil(ms / 1000);
  const label = timer.phase === "break" ? "Break" : timer.phase === "paused" ? "Paused" : timer.phase === "focus" ? "Deep work" : "Ready";
  const stroke = timer.phase === "break" ? "var(--subject-5)" : timer.phase === "paused" ? "var(--text-faint)" : "var(--accent)";
  return (
    <figure className={`relative aspect-square [container-type:inline-size] ${className}`} aria-label={`${label}, ${formatTimer(ms)} left`} data-focus-dial data-phase={timer.phase}>
      <svg viewBox="0 0 300 300" className="size-full -rotate-90" aria-hidden>
        <circle cx={150} cy={150} r={R} fill="none" stroke="var(--border-strong)" strokeWidth={8} opacity={0.55} />
        <circle data-arc cx={150} cy={150} r={R} fill="none" stroke={stroke} strokeWidth={8} strokeLinecap="round" strokeDasharray={C} strokeDashoffset={C * (1 - left)} />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center gap-[2cqw]">
        <span className="font-mono uppercase text-text-faint" style={{ fontSize: "max(11px, 3cqw)", letterSpacing: "0.16em" }}>{label}</span>
        <span className="type-figure flex items-baseline leading-none text-text" style={{ fontSize: "24cqw", fontWeight: 400 }} data-focus-digits>
          <span className="sr-only">{formatTimer(ms)}</span>
          <span aria-hidden className="flex items-baseline">
            <RollingNumber value={Math.floor(secs / 60)} minDigits={2} mono={false} fixedWidth />
            <span className="mx-[0.03em] -translate-y-[0.06em] text-text-faint">:</span>
            <RollingNumber value={secs % 60} minDigits={2} mono={false} fixedWidth />
          </span>
        </span>
        {closed && (
          <svg viewBox="0 0 24 24" width="9%" height="9%" fill="none" stroke="var(--accent)" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" aria-hidden data-ink-check>
            <motion.path d="m5 12.5 4.5 4.5L19 7.5" initial={allowed ? { pathLength: 0 } : false} animate={{ pathLength: 1 }} transition={allowed ? tweens.ink : { duration: 0 }} />
          </svg>
        )}
      </div>
    </figure>
  );
}
