/**
 * Focus timer (Pomodoro) as a pure state machine. The Study Mode top bar drives it;
 * while a focus block runs, `useFocus.active` is true and non-urgent nudges queue
 * until the break (blueprint §D2).
 */

export const FOCUS_MIN = 25;
export const BREAK_MIN = 5;

export type FocusTimer =
  | { phase: "idle"; blocks: number }
  | { phase: "focus"; endsAt: number; blocks: number }
  | { phase: "paused"; remainingMs: number; blocks: number }
  | { phase: "break"; endsAt: number; blocks: number };

export const IDLE: FocusTimer = { phase: "idle", blocks: 0 };

export function startFocus(t: FocusTimer, now: number, minutes = FOCUS_MIN): FocusTimer {
  return { phase: "focus", endsAt: now + minutes * 60_000, blocks: t.blocks };
}

export function pause(t: FocusTimer, now: number): FocusTimer {
  if (t.phase !== "focus") return t;
  return { phase: "paused", remainingMs: Math.max(0, t.endsAt - now), blocks: t.blocks };
}

export function resume(t: FocusTimer, now: number): FocusTimer {
  if (t.phase !== "paused") return t;
  return { phase: "focus", endsAt: now + t.remainingMs, blocks: t.blocks };
}

export function stop(t: FocusTimer): FocusTimer {
  return { phase: "idle", blocks: t.blocks };
}

/**
 * Advance time. A finished focus block counts and rolls into a break; a finished
 * break returns to idle (the next block is the student's choice, not ours).
 */
export function tick(t: FocusTimer, now: number, breakMinutes = BREAK_MIN): FocusTimer {
  if (t.phase === "focus" && now >= t.endsAt) {
    return { phase: "break", endsAt: t.endsAt + breakMinutes * 60_000, blocks: t.blocks + 1 };
  }
  if (t.phase === "break" && now >= t.endsAt) return { phase: "idle", blocks: t.blocks };
  return t;
}

/** Is a focus block holding nudges back? Paused counts: the student is still in the block. */
export function isFocusing(t: FocusTimer): boolean {
  return t.phase === "focus" || t.phase === "paused";
}

export function remainingMs(t: FocusTimer, now: number): number {
  if (t.phase === "focus" || t.phase === "break") return Math.max(0, t.endsAt - now);
  if (t.phase === "paused") return t.remainingMs;
  return FOCUS_MIN * 60_000;
}

/** "24:59" */
export function formatTimer(ms: number): string {
  const total = Math.ceil(ms / 1000);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}
