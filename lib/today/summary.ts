import { differenceInCalendarDays } from "date-fns";

/**
 * The one-line status under the Today greeting (blueprint §B2: "Two classes left and
 * one submission. Thermo in 3 days."). Pure, so onboarding's hand-off frame and the
 * real Today screen produce exactly the same words from the same data.
 */

const WORDS = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];
const word = (n: number) => WORDS[n] ?? String(n);
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function greetingFor(hour: number): string {
  if (hour < 5) return "Late night";
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

export interface SummaryInput {
  now: number;
  hasTimetable: boolean;
  /** classes still to start today */
  classesLeft: number;
  /** not-done deadlines due before midnight */
  dueToday: number;
  /** soonest upcoming exam, if any */
  nextExam?: { title: string; at: number };
}

export function todaySummary(i: SummaryInput): string {
  const parts: string[] = [];

  if (!i.hasTimetable) {
    parts.push("Your semester is set up. Add your timetable next — it takes about two minutes.");
  } else {
    const classes =
      i.classesLeft === 0
        ? "No more classes today"
        : `${cap(word(i.classesLeft))} ${i.classesLeft === 1 ? "class" : "classes"} left`;
    const due =
      i.dueToday === 0 ? "" : ` and ${word(i.dueToday)} ${i.dueToday === 1 ? "submission" : "submissions"}`;
    parts.push(`${classes}${due}.`);
  }

  if (i.nextExam) {
    const days = differenceInCalendarDays(i.nextExam.at, i.now); // calendar days, not 24h blocks
    if (days <= 0) parts.push(`${i.nextExam.title} is today.`);
    else if (days === 1) parts.push(`${i.nextExam.title} tomorrow.`);
    else if (days <= 14) parts.push(`${i.nextExam.title} in ${days} days.`);
  }

  return parts.join(" ");
}
