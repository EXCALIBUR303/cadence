import { calendarDays, parseDay } from "./time";

export type SemesterProgress = {
  /** share of the semester's days that have passed, 0 to 1 */
  elapsed: number;
  /** calendar days from today to the last day (0 on or after it) */
  daysLeft: number;
  /** the current week, 1 to `weeks` */
  week: number;
  /** the semester's length in whole weeks (a part week counts) */
  weeks: number;
  /** before it starts, running, or over */
  phase: "before" | "running" | "over";
};

/** Where the semester stands in time: purely dates, no study data. */
export function semesterProgress(sem: { startDate: string; endDate: string }, now: number): SemesterProgress {
  const start = parseDay(sem.startDate);
  const end = parseDay(sem.endDate);
  const total = Math.max(1, calendarDays(start, end) + 1); // both end days count
  const weeks = Math.max(1, Math.ceil(total / 7));
  const passed = calendarDays(start, now); // 0 on the first day
  const elapsed = Math.min(1, Math.max(0, passed / total));
  const daysLeft = Math.max(0, calendarDays(now, end));
  const week = Math.min(weeks, Math.max(1, Math.floor(passed / 7) + 1));
  const phase = now < start && passed < 0 ? "before" : calendarDays(now, end) < 0 ? "over" : "running";
  return { elapsed, daysLeft, week, weeks, phase };
}
