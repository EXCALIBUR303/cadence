import { addDays, startOfDay, startOfWeek } from "date-fns";
import { dayKey, sessionMs, type SessionLike } from "./time";

/** A day counts as "studied" from this many minutes. */
export const ACTIVE_MINUTES = 10;

export type GridDay = { day: number; key: string; minutes: number; active: boolean; /** after today: not yet */ future: boolean };
export type Consistency = {
  /** days with at least 10 minutes, within the window */
  activeDays: number;
  /** consecutive studied days up to today (or up to yesterday while today has not been studied yet) */
  currentStreak: number;
  /** the longest run of studied days anywhere in the history */
  longestStreak: number;
  /** `weeks` columns of 7 days, Monday first, the last column ending with this week */
  grid: GridDay[][];
};

/** How steadily the student studies. Minutes per day are the sum of that day's sessions (capped at 4 h each). */
export function consistency(sessions: SessionLike[], now: number, weeks: number, liveId?: string): Consistency {
  const minutesByKey = new Map<string, number>();
  for (const s of sessions) {
    const ms = sessionMs(s, now, liveId);
    if (ms > 0) minutesByKey.set(dayKey(s.startedAt), (minutesByKey.get(dayKey(s.startedAt)) ?? 0) + ms / 60_000);
  }
  const isActive = (key: string) => (minutesByKey.get(key) ?? 0) >= ACTIVE_MINUTES;

  // the grid: Monday-first weeks, ending with the one that contains today
  const today = startOfDay(now);
  const lastMonday = startOfWeek(today, { weekStartsOn: 1 });
  const grid: GridDay[][] = [];
  let activeDays = 0;
  for (let w = weeks - 1; w >= 0; w--) {
    const col: GridDay[] = [];
    for (let d = 0; d < 7; d++) {
      const day = addDays(lastMonday, -w * 7 + d).getTime();
      const key = dayKey(day);
      const minutes = minutesByKey.get(key) ?? 0;
      const future = day > today.getTime();
      const active = !future && minutes >= ACTIVE_MINUTES;
      if (active) activeDays++;
      col.push({ day, key, minutes, active, future });
    }
    grid.push(col);
  }

  // streaks over the whole history, by day
  const keys = [...minutesByKey.keys()].filter(isActive).sort();
  let longest = 0;
  let run = 0;
  let prev: number | null = null;
  for (const k of keys) {
    const t = startOfDay(new Date(`${k}T00:00:00`)).getTime();
    run = prev !== null && Math.round((t - prev) / 86_400_000) === 1 ? run + 1 : 1;
    longest = Math.max(longest, run);
    prev = t;
  }
  let current = 0;
  let cursor = isActive(dayKey(today.getTime())) ? today : addDays(today, -1); // today is not a break until it has ended
  while (isActive(dayKey(cursor.getTime()))) {
    current++;
    cursor = addDays(cursor, -1);
  }
  return { activeDays, currentStreak: current, longestStreak: longest, grid };
}
