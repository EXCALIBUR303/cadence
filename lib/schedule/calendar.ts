import { addDays, addMonths, endOfMonth, format, isSameDay, isSameMonth, startOfDay, startOfMonth, startOfWeek } from "date-fns";
import type { Deadline, Exam, ID, ISODate, Subject } from "@/lib/db/types";
import { parseViewDate } from "@/lib/today/date-view";
import { formatClock } from "./format";
import type { Occurrence } from "./recurrence";
import { toISODate } from "./time";

/**
 * Schedule's calendar (docs/v3 §6.6): the tab and view in the URL, the day or month the stepper
 * moves, and the Month grid's numbers. Pure, so the grid, the popover and their tests read the same
 * thing. A day's class dots are the real expanded occurrences (holidays, skipped, moved and extra
 * classes already applied by `expandOccurrences`).
 */
export const SCHEDULE_TABS = ["calendar", "exams", "deadlines", "semester"] as const;
export type ScheduleTab = (typeof SCHEDULE_TABS)[number];
export const TAB_LABEL: Record<ScheduleTab, string> = { calendar: "Calendar", exams: "Exams", deadlines: "Deadlines", semester: "Semester" };
export type CalendarView = "week" | "month";

export interface ScheduleView {
  tab: ScheduleTab;
  view: CalendarView;
  /** the start of the day the visible week or month is built around (today unless `?date=`) */
  anchor: number;
  /** true when `?date=` named a day other than today */
  dated: boolean;
}

export function parseScheduleView(get: (key: string) => string | null | undefined, now: number): ScheduleView {
  const tabRaw = get("tab");
  const tab = (SCHEDULE_TABS as readonly string[]).includes(tabRaw ?? "") ? (tabRaw as ScheduleTab) : "calendar";
  const view: CalendarView = get("view") === "month" ? "month" : "week";
  const picked = parseViewDate(get("date"), now);
  return { tab, view, anchor: picked ?? startOfDay(now).getTime(), dated: picked !== undefined };
}

/** The query string for a view. Defaults are left out so a bookmark of plain /schedule stays plain. */
export function scheduleQuery(v: { tab: ScheduleTab; view: CalendarView; date?: number | null }, now: number): string {
  const q = new URLSearchParams();
  if (v.tab !== "calendar") q.set("tab", v.tab);
  if (v.tab === "calendar" && v.view === "month") q.set("view", "month");
  if (v.tab === "calendar" && v.date != null && !isSameDay(v.date, now)) q.set("date", format(v.date, "yyyy-MM-dd"));
  const s = q.toString();
  return s ? `?${s}` : "";
}

/** One step of the stepper: a week, or a month (landing on its first day). */
export function stepAnchor(anchor: number, view: CalendarView, delta: number): number {
  return view === "week" ? startOfDay(addDays(anchor, 7 * delta)).getTime() : startOfMonth(addMonths(anchor, delta)).getTime();
}

/** The Monday of the week around `anchor`. */
export const weekStart = (anchor: number): number => startOfWeek(anchor, { weekStartsOn: 1 }).getTime();

/** "24 – 30 Nov" or "30 Nov – 6 Dec" for a week (the year only when it is not this one), "November 2026" for a month. */
export function periodLabel(anchor: number, view: CalendarView, now: number): string {
  if (view === "month") return format(anchor, "MMMM yyyy");
  const a = new Date(weekStart(anchor));
  const b = addDays(a, 6);
  const year = a.getFullYear() === b.getFullYear() && a.getFullYear() === new Date(now).getFullYear() ? "" : ` ${b.getFullYear()}`;
  return a.getMonth() === b.getMonth() ? `${format(a, "d")} – ${format(b, "d MMM")}${year}` : `${format(a, "d MMM")} – ${format(b, "d MMM")}${year}`;
}

/** Is `now` inside the week that starts on `monday`? (The now line shows only then.) */
export function isCurrentWeek(monday: number, now: number): boolean {
  return now >= monday && now < addDays(monday, 7).getTime();
}

export interface MonthClass {
  id: string;
  subjectId: ID;
  subject: string;
  color: string;
  start: number;
  end: number;
  room?: string;
  moved: boolean;
  extra: boolean;
}
export interface MonthItem {
  id: ID;
  title: string;
  at: number;
  subjectId?: ID;
  subject?: string;
  color?: string;
}
export interface MonthDay {
  date: ISODate;
  /** the day of the month, 1–31 */
  n: number;
  at: number;
  inMonth: boolean;
  isToday: boolean;
  isHoliday: boolean;
  classes: MonthClass[];
  exams: MonthItem[];
  deadlines: MonthItem[];
  /** "Tuesday 25 November: 3 classes, 1 exam" for the cell's label */
  label: string;
  empty: boolean;
}

type SubjectLite = Pick<Subject, "id" | "name" | "color">;
export interface MonthInput {
  /** any day in the month to show */
  anchor: number;
  now: number;
  subjects: SubjectLite[];
  occurrences: Occurrence[];
  exams: Array<Pick<Exam, "id" | "title" | "subjectId" | "startsAt" | "status">>;
  deadlines: Array<Pick<Deadline, "id" | "title" | "subjectId" | "dueAt" | "done">>;
  holidays?: readonly ISODate[];
}

/** The 42 days of the month grid (6 weeks, Monday first) starting at the Monday on or before the 1st. */
export function monthDays(anchor: number): number[] {
  const first = weekStart(startOfMonth(anchor).getTime());
  return Array.from({ length: 42 }, (_, i) => addDays(first, i).getTime());
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export function buildMonth(i: MonthInput): { weeks: MonthDay[][]; first: number; last: number } {
  const byId = new Map(i.subjects.map((s) => [s.id, s]));
  const holidays = new Set(i.holidays ?? []);
  const month = startOfMonth(i.anchor).getTime();
  const days = monthDays(i.anchor);
  const key = (ms: number) => toISODate(new Date(ms));

  const classesBy = new Map<ISODate, MonthClass[]>();
  for (const o of i.occurrences) {
    if (o.status === "cancelled") continue;
    const s = byId.get(o.subjectId);
    const list = classesBy.get(o.date) ?? [];
    list.push({ id: o.id, subjectId: o.subjectId, subject: s?.name ?? "Class", color: s ? `var(--${s.color})` : "var(--accent)", start: o.start, end: o.end, room: o.room, moved: o.status === "moved", extra: o.status === "extra" });
    classesBy.set(o.date, list);
  }
  const item = (id: ID, title: string, at: number, subjectId?: ID): MonthItem => {
    const s = subjectId ? byId.get(subjectId) : undefined;
    return { id, title, at, subjectId, subject: s?.name, color: s ? `var(--${s.color})` : undefined };
  };
  const examsBy = new Map<ISODate, MonthItem[]>();
  for (const e of i.exams) {
    if (e.status === "archived") continue;
    const k = key(e.startsAt);
    examsBy.set(k, [...(examsBy.get(k) ?? []), item(e.id, e.title, e.startsAt, e.subjectId)]);
  }
  const dueBy = new Map<ISODate, MonthItem[]>();
  for (const d of i.deadlines) {
    if (d.done) continue;
    const k = key(d.dueAt);
    dueBy.set(k, [...(dueBy.get(k) ?? []), item(d.id, d.title, d.dueAt, d.subjectId)]);
  }

  const out: MonthDay[] = days.map((at) => {
    const date = key(at);
    const classes = (classesBy.get(date) ?? []).sort((a, b) => a.start - b.start);
    const exams = (examsBy.get(date) ?? []).sort((a, b) => a.at - b.at);
    const deadlines = (dueBy.get(date) ?? []).sort((a, b) => a.at - b.at);
    const parts = [classes.length ? plural(classes.length, "class", "classes") : "", exams.length ? plural(exams.length, "exam") : "", deadlines.length ? plural(deadlines.length, "deadline") : ""].filter(Boolean);
    const holiday = holidays.has(date);
    return {
      date,
      n: new Date(at).getDate(),
      at,
      inMonth: isSameMonth(at, month),
      isToday: isSameDay(at, i.now),
      isHoliday: holiday,
      classes,
      exams,
      deadlines,
      label: `${format(at, "EEEE d MMMM")}: ${parts.length ? parts.join(", ") : holiday ? "holiday" : "nothing scheduled"}`,
      empty: parts.length === 0,
    };
  });
  const weeks = Array.from({ length: 6 }, (_, w) => out.slice(w * 7, w * 7 + 7));
  return { weeks, first: month, last: endOfMonth(month).getTime() };
}

/** The lines of a day popover: "09:00 – 10:00 · Data Structures · 204". */
export function classLine(c: MonthClass): string {
  return `${formatClock(c.start)} – ${formatClock(c.end)}`;
}
