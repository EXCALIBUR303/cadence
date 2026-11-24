"use client";

import Link from "next/link";
import { SessionTrack } from "@/components/focus/session-track";
import { RollingNumber } from "@/components/motion/rolling-number";
import { formatTimer, remainingMs } from "@/lib/study/focus-timer";
import { useFocusTimer } from "@/lib/study/use-focus-timer";
import { Tile } from "./tile";

const PlayIcon = () => (
  <svg viewBox="0 0 16 16" width={16} height={16} fill="currentColor" aria-hidden><path d="M5 3.2v9.6a.6.6 0 0 0 .92.5l7.4-4.8a.6.6 0 0 0 0-1L5.92 2.7A.6.6 0 0 0 5 3.2Z" /></svg>
);
const PauseIcon = () => (
  <svg viewBox="0 0 16 16" width={16} height={16} fill="currentColor" aria-hidden><rect x="3.5" y="3" width="3" height="10" rx="1" /><rect x="9.5" y="3" width="3" height="10" rx="1" /></svg>
);
const ResetIcon = () => (
  <svg viewBox="0 0 16 16" width={15} height={15} fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M3 8a5 5 0 1 0 1.6-3.7" /><path d="M3 2.5v3h3" /></svg>
);

/**
 * Today's Focus tile: the shared 25-minute timer. Play, pause and reset work in place; the
 * session track shows the blocks done in this round; "Open focus mode" goes to `/focus`. It is
 * hidden when another day is shown (nothing here is read-only).
 */
export function FocusTile({ span }: { span?: string }) {
  const f = useFocusTimer();
  const phase = f.timer.phase;
  const ms = remainingMs(f.timer, f.now);
  const secs = Math.ceil(ms / 1000);
  const running = phase === "focus";
  const label = phase === "break" ? "Break" : phase === "paused" ? "Paused" : "Deep work";
  return (
    <Tile title="Focus" testId="focus" span={span} action={{ label: "Open focus mode", href: "/focus" }}>
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <div className="flex min-w-0 flex-col gap-1">
          <p className="tabular font-display text-3xl leading-none" data-focus-tile-time aria-label={formatTimer(ms)}>
            <span className="sr-only">{formatTimer(ms)}</span>
            <span aria-hidden className="flex items-baseline">
              <RollingNumber value={Math.floor(secs / 60)} minDigits={2} mono={false} fixedWidth />
              <span className="mx-[0.03em] -translate-y-[0.05em] text-text-faint">:</span>
              <RollingNumber value={secs % 60} minDigits={2} mono={false} fixedWidth />
            </span>
          </p>
          <p className="text-xs text-text-muted" data-focus-label>{label}</p>
        </div>
        <div className="relative z-10 flex shrink-0 items-center gap-2">
          {(phase === "focus" || phase === "paused") && (
            <button type="button" onClick={f.reset} aria-label="Reset the focus timer" className="grid size-10 place-items-center rounded-pill border border-border-strong text-text-muted transition-colors hover:bg-surface-2 hover:text-text pointer-coarse:size-11">
              <ResetIcon />
            </button>
          )}
          <button
            type="button"
            onClick={() => (phase === "focus" ? f.pause() : phase === "paused" ? f.resume() : phase === "break" ? f.stop() : f.start())}
            aria-label={phase === "focus" ? "Pause focus" : phase === "paused" ? "Resume focus" : phase === "break" ? "Skip the break" : "Start focus"}
            className="grid size-11 place-items-center rounded-pill bg-accent text-accent-fg transition-colors hover:bg-[color-mix(in_oklab,var(--accent),var(--text)_12%)]"
          >
            {running ? <PauseIcon /> : <PlayIcon />}
          </button>
        </div>
      </div>
      <div className="flex items-center justify-between gap-3">
        <SessionTrack timer={f.timer} />
        <Link href="/focus" className="sr-only">Focus mode</Link>
      </div>
    </Tile>
  );
}
