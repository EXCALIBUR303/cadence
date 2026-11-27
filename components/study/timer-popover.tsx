"use client";

import * as Popover from "@radix-ui/react-popover";
import Link from "next/link";
import { formatTimer, remainingMs, type FocusTimer } from "@/lib/study/focus-timer";

export type TimerActions = { start: () => void; pause: () => void; resume: () => void; reset: () => void; stop: () => void };

const surface = "surface-pop z-50 w-60 max-w-[calc(100vw-1.5rem)] rounded-card border border-border-strong bg-surface-3 p-4 shadow-elev-3 outline-none";
const btn = "inline-flex h-9 items-center justify-center rounded-pill border border-border-strong px-4 text-sm transition-colors hover:bg-surface-2 pointer-coarse:min-h-11";

/**
 * Study's timer. The button shows the time and what the block is doing; it opens a small popover
 * with Start / Pause / Resume, Reset, and a link to focus mode. The timer is the shared one, so a
 * block started on Today or `/focus` shows here too. Study itself stays still: no motion here.
 */
export function TimerPopover({ timer, now, actions }: { timer: FocusTimer; now: number; actions: TimerActions }) {
  const ms = remainingMs(timer, now);
  const phase = timer.phase;
  const label =
    phase === "break" ? `Break, ${formatTimer(ms)} left` : phase === "paused" ? `Focus paused at ${formatTimer(ms)}` : phase === "focus" ? `Focusing, ${formatTimer(ms)} left` : `${formatTimer(ms)}, focus timer`;
  const dot = phase === "break" ? "var(--subject-5)" : phase === "paused" ? "var(--text-faint)" : phase === "focus" ? "var(--accent)" : "var(--text-faint)";
  return (
    <Popover.Root>
      <Popover.Trigger asChild>
        <button
          type="button"
          aria-label={label}
          data-focus-timer={phase}
          className="tabular inline-flex h-9 shrink-0 items-center gap-2 rounded-pill border border-border px-3 pointer-coarse:h-11 pointer-coarse:px-2 text-xs text-text-muted transition-colors hover:bg-surface-2 hover:text-text"
          style={phase === "focus" ? { color: "var(--text)" } : undefined}
        >
          <span className="size-1.5 rounded-pill" style={{ background: dot }} aria-hidden />
          {phase === "break" ? "Break " : ""}
          {formatTimer(ms)}
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content side="bottom" align="end" sideOffset={8} collisionPadding={12} className={surface}>
          <p className="tabular text-center font-display text-4xl" aria-hidden>{formatTimer(ms)}</p>
          <p className="mt-1 text-center text-xs text-text-muted">{phase === "break" ? "Break" : phase === "paused" ? "Paused" : phase === "focus" ? "Focusing" : "Deep work · 25 minutes"}</p>
          <div className="mt-4 flex items-center justify-center gap-2">
            {phase === "idle" && <button type="button" onClick={actions.start} className={`${btn} bg-accent text-accent-fg`}>Start</button>}
            {phase === "focus" && <button type="button" onClick={actions.pause} className={btn}>Pause</button>}
            {phase === "paused" && <button type="button" onClick={actions.resume} className={`${btn} bg-accent text-accent-fg`}>Resume</button>}
            {phase === "break" && <button type="button" onClick={actions.stop} className={btn}>Skip break</button>}
            {phase !== "idle" && phase !== "break" && <button type="button" onClick={actions.reset} className={btn}>Reset</button>}
          </div>
          <Link href="/focus" className="mt-3 block rounded-chip px-3 py-2 text-center text-sm text-text-muted transition-colors hover:bg-surface-2 hover:text-text">Open focus mode</Link>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
