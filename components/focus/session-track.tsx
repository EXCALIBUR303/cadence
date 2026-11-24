import { trackFor } from "@/lib/focus-session";
import type { FocusTimer } from "@/lib/study/focus-timer";

/** Four blocks in a row; the ones done in this round are filled. Words, not colour, carry the count. */
export function SessionTrack({ timer, className = "" }: { timer: FocusTimer; className?: string }) {
  const t = trackFor(timer.blocks, timer.phase);
  return (
    <ol className={`flex items-center gap-2 ${className}`} aria-label={`${t.done} of ${t.total} blocks done`} data-track data-done={t.done}>
      {Array.from({ length: t.total }, (_, i) => (
        <li key={i} aria-hidden className={`size-2.5 rounded-pill border transition-colors ${i < t.done ? "border-transparent bg-accent" : "border-border-strong"}`} data-pip={i < t.done ? "done" : "open"} />
      ))}
    </ol>
  );
}
