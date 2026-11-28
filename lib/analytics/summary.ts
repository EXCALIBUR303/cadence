import { format } from "date-fns";
import type { Consistency } from "./consistency";
import type { DeadlineLoad } from "./deadlines";
import type { DayActivity, DayFocus } from "./activity";
import type { ExamReadiness } from "./readiness";
import { ratio, type SubjectProgress, type Tally } from "./revision";
import type { SemesterProgress } from "./semester";

/**
 * One sentence per chart, built from the same `lib/analytics` result the chart draws (§7: "You read
 * 3 h 10 min this week, most on Wednesday"). The answer the chart gives, for anyone who can't or
 * doesn't want to read it off the bars. Pure, so the wording is unit-tested.
 */

/** "45 min", "1 h 05 min", "2 h". */
export function minutesLabel(m: number): string {
  const r = Math.round(m);
  if (r < 60) return `${r} min`;
  const h = Math.floor(r / 60);
  const rest = r % 60;
  return rest ? `${h} h ${String(rest).padStart(2, "0")} min` : `${h} h`;
}

/** 0.667 → "67%". */
export const pct = (r: number): string => `${Math.round(r * 100)}%`;

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const day = (ms: number) => format(ms, "EEE d MMM");
const pdfs = (t: Tally) => `${t.revised} of ${plural(t.total, "PDF")}`;

export function semesterSummary(time: SemesterProgress, revision: Tally): string {
  const read = revision.total === 0 ? "no PDFs added yet" : `${pdfs(revision)} revised (${pct(revision.revised / revision.total)})`;
  if (time.phase === "before") return `The semester hasn't started yet; ${read}.`;
  if (time.phase === "over") return `The semester is over; ${read}.`;
  return `Week ${time.week} of ${time.weeks}: ${pct(time.elapsed)} of the semester has passed and ${read}.`;
}

/** Only subjects with PDFs (the chart leaves the others out too). */
export function subjectProgressSummary(subjects: SubjectProgress[]): string {
  const withPdfs = subjects.filter((s) => s.tally.total > 0);
  if (withPdfs.length === 0) return "No subject has PDFs yet.";
  const byRatio = [...withPdfs].sort((a, b) => (ratio(b.tally) ?? 0) - (ratio(a.tally) ?? 0));
  const top = byRatio[0];
  if (withPdfs.length === 1) return `${top.name}: ${pdfs(top.tally)} revised.`;
  const last = byRatio[byRatio.length - 1];
  const lead = `${top.name} is furthest along, ${pdfs(top.tally)} revised`;
  if (last.tally.revised === 0) return `${lead}; ${last.name} has none revised yet.`;
  return `${lead}; ${last.name} is least, ${pdfs(last.tally)}.`;
}

export function unitSummary(subjects: SubjectProgress[]): string {
  const units = subjects.flatMap((s) => s.units).filter((u) => u.tally.total > 0);
  if (units.length === 0) return "No unit has PDFs yet.";
  const full = units.filter((u) => u.tally.revised === u.tally.total).length;
  const partly = units.filter((u) => u.tally.revised > 0 && u.tally.revised < u.tally.total).length;
  const rest = partly ? `, ${partly} partly` : "";
  return `${full} of ${plural(units.length, "unit")} fully revised${rest}.`;
}

const inDays = (d: number) => (d <= 0 ? "today" : d === 1 ? "tomorrow" : `in ${d} days`);

/** `exams` as the chart gets them: upcoming, soonest first. */
export function examReadinessSummary(exams: ExamReadiness[]): string {
  if (exams.length === 0) return "No exams ahead.";
  const next = [...exams].sort((a, b) => a.startsAt - b.startsAt)[0];
  const ready = next.coverage === null ? "with no PDFs in its syllabus yet" : `${pct(next.coverage)} revised (${pdfs(next.tally)})`;
  const more = exams.length > 1 ? ` ${plural(exams.length - 1, "more exam")} after it.` : "";
  return `Next: ${next.title} ${inDays(next.daysLeft)}, ${ready}.${more}`;
}

/** `activity` and `focus` are the days the chart is showing (7 or 28). */
export function activitySummary(activity: DayActivity[], focus: DayFocus[]): string {
  const total = activity.reduce((n, d) => n + d.minutes, 0);
  const span = `the last ${plural(activity.length, "day")}`;
  if (Math.round(total) === 0) return `No reading in ${span}.`;
  const best = activity.reduce((a, b) => (b.minutes > a.minutes ? b : a));
  const keys = new Set(activity.map((d) => d.key));
  const blocks = focus.filter((f) => keys.has(f.key)).reduce((n, f) => n + f.blocks, 0);
  const focusPart = blocks ? `; ${plural(blocks, "focus block")} completed` : "";
  return `You read ${minutesLabel(total)} in ${span}, most on ${day(best.day)} (${minutesLabel(best.minutes)})${focusPart}.`;
}

export function consistencySummary(data: Consistency): string {
  const window = data.grid.flat().filter((d) => !d.future).length;
  return `You studied on ${data.activeDays} of the last ${plural(window, "day")}; current streak ${plural(data.currentStreak, "day")}, longest ${plural(data.longestStreak, "day")}.`;
}

export function deadlineSummary(load: DeadlineLoad): string {
  const pending = load.days.reduce((n, d) => n + d.due, 0);
  const late = load.overdueEarlier + load.days.reduce((n, d) => n + d.overdue, 0);
  const done = load.days.reduce((n, d) => n + d.done, 0);
  const span = `the next ${plural(load.days.length, "day")}`;
  const latePart = late ? ` ${plural(late, "deadline")} overdue.` : "";
  if (pending === 0) return `Nothing left due in ${span}${done ? ` (${done} done)` : ""}.${latePart}`;
  const busiest = load.days.reduce((a, b) => (b.due > a.due ? b : a));
  const peak = pending > 1 ? `, the most on ${day(busiest.day)} (${busiest.due})` : `, on ${day(busiest.day)}`;
  return `${plural(pending, "deadline")} due in ${span}${peak}.${latePart}`;
}
