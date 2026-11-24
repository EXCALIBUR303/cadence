import type { FocusLogEntry, ID } from "@/lib/db/types";
import { FOCUS_MIN, remainingMs, type FocusTimer } from "@/lib/study/focus-timer";

/**
 * The pure rules for turning a focus block into a `focusLog` row (docs/v3 §6.5), and for the
 * four-block session track. The shared store (`lib/focus.ts`) calls these; nothing here reads a clock.
 */
export type FocusTarget = { subjectId?: ID; materialId?: ID };

const FOCUS_MS = FOCUS_MIN * 60_000;

/** A block that ran to its end: a completed 25 minutes, logged against what the student chose. */
export function completedBlock(id: string, startedAt: number, endsAt: number, target: FocusTarget): FocusLogEntry {
  return { id, startedAt, endedAt: endsAt, minutes: FOCUS_MIN, completed: true, ...(target.subjectId ? { subjectId: target.subjectId } : {}), ...(target.materialId ? { materialId: target.materialId } : {}) };
}

/**
 * A block the student reset part-way. Under a minute is nothing worth keeping (a mis-tap), so no
 * row; otherwise its minutes count towards the charts but it is not a completed block.
 */
export function resetBlock(id: string, startedAt: number, timer: FocusTimer, now: number, target: FocusTarget): FocusLogEntry | undefined {
  if (timer.phase !== "focus" && timer.phase !== "paused") return undefined;
  const doneMs = Math.min(FOCUS_MS, Math.max(0, FOCUS_MS - remainingMs(timer, now)));
  const minutes = Math.floor(doneMs / 60_000);
  if (minutes < 1) return undefined;
  return { id, startedAt, endedAt: now, minutes, completed: false, ...(target.subjectId ? { subjectId: target.subjectId } : {}), ...(target.materialId ? { materialId: target.materialId } : {}) };
}

export const TRACK_SIZE = 4;

/**
 * The session track: four blocks, how many are done in the current round of four. After the
 * fourth the track reads full until the next block starts a new round.
 */
export function trackFor(blocks: number, phase: FocusTimer["phase"]): { done: number; round: number; total: number } {
  if (blocks <= 0) return { done: 0, round: 1, total: TRACK_SIZE };
  const done = ((blocks - 1) % TRACK_SIZE) + 1;
  const round = Math.floor((blocks - 1) / TRACK_SIZE) + 1;
  // a fresh round starts with the first block of the next four (while idle or focusing after a full set)
  if (done === TRACK_SIZE && (phase === "focus" || phase === "paused")) return { done: 0, round: round + 1, total: TRACK_SIZE };
  return { done, round, total: TRACK_SIZE };
}

/** "Block 2 of 4 done. Take five." and, after the fourth, a longer rest. */
export function completionMessage(blocks: number): string {
  const { done } = trackFor(blocks, "break");
  return done === TRACK_SIZE ? "Block 4 of 4 done. That is a full set. Take five." : `Block ${done} of ${TRACK_SIZE} done. Take five.`;
}
