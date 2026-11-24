import { addDays, endOfDay, format, isSameDay, isValid, parse, startOfDay } from "date-fns";

/**
 * `/today?date=2026-11-26` shows another day, read-only. Today itself has no parameter, so a
 * bookmark of plain `/today` is always today. A value that is not a real date is ignored.
 */
const FORMAT = "yyyy-MM-dd";

/** The start of the viewed day, or undefined when the parameter is absent, invalid, or today. */
export function parseViewDate(param: string | null | undefined, now: number): number | undefined {
  if (!param || !/^\d{4}-\d{2}-\d{2}$/.test(param)) return undefined;
  const d = parse(param, FORMAT, new Date(now));
  if (!isValid(d) || format(d, FORMAT) !== param) return undefined; // 2026-02-31 and friends
  return isSameDay(d, now) ? undefined : startOfDay(d).getTime();
}

/** The parameter for a day, or null for today (the URL then carries no `date`). */
export function viewDateParam(day: number, now: number): string | null {
  return isSameDay(day, now) ? null : format(day, FORMAT);
}

/** The day `delta` days from the one shown (`viewing` undefined means today). */
export function stepViewDate(viewing: number | undefined, now: number, delta: number): number {
  return startOfDay(addDays(viewing ?? now, delta)).getTime();
}

/**
 * The instant the day's screens measure "now" against: the first moment of a future day (every
 * class is still to come), the last moment of a past day (every class is behind), or the real now.
 */
export function referenceNow(viewing: number | undefined, now: number): number {
  if (viewing === undefined) return now;
  return viewing > now ? startOfDay(viewing).getTime() : endOfDay(viewing).getTime();
}

/** "today" · "tomorrow" · "yesterday" · the weekday and date, for the banner. */
export function relativeDayLabel(day: number, now: number): string {
  const diff = Math.round((startOfDay(day).getTime() - startOfDay(now).getTime()) / 86_400_000);
  if (diff === 0) return "Today";
  if (diff === 1) return "Tomorrow";
  if (diff === -1) return "Yesterday";
  return format(day, "EEE d MMM");
}
