import { addDays, differenceInCalendarDays, format, startOfDay } from "date-fns";

/** The local calendar day of an instant, as the key every analytics series is grouped by. */
export const dayKey = (ms: number): string => format(ms, "yyyy-MM-dd");

/** The start (local midnight) of each of the last `n` days, oldest first, ending with today. */
export function lastDays(now: number, n: number): number[] {
  const today = startOfDay(now);
  return Array.from({ length: Math.max(0, n) }, (_, i) => addDays(today, -(n - 1 - i)).getTime());
}

/** A "yyyy-MM-dd" semester date as a local day start. */
export const parseDay = (iso: string): number => {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, (m ?? 1) - 1, d ?? 1).getTime();
};

export const calendarDays = (from: number, to: number) => differenceInCalendarDays(to, from);

/** A study session's length in ms: its recorded span, capped at 4 hours (a tab left open is not 9 hours of study). */
export const SESSION_CAP_MS = 4 * 3_600_000;

export type SessionLike = { id: string; startedAt: number; endedAt?: number };

/**
 * How long a session counts for. A finished session counts its span, capped at 4 h. One with no
 * end counts only if it is the live one (`liveId`), up to `now`; otherwise it was abandoned and is
 * worth nothing.
 */
export function sessionMs(s: SessionLike, now: number, liveId?: string): number {
  if (s.endedAt !== undefined) return Math.min(SESSION_CAP_MS, Math.max(0, s.endedAt - s.startedAt));
  if (liveId !== undefined && s.id === liveId) return Math.min(SESSION_CAP_MS, Math.max(0, now - s.startedAt));
  return 0;
}
