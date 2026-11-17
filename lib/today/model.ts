import { addDays, differenceInCalendarDays, endOfDay, format, isSameDay, startOfDay } from "date-fns";
import type { Deadline, Exam, ID, Subject } from "@/lib/db/types";
import type { Occurrence } from "@/lib/schedule/recurrence";
import { formatClock } from "@/lib/schedule/format";
import { DAY } from "@/lib/schedule/time";
import { examRailSize, urgencyFor, type ExamRailSize, type Urgency } from "@/lib/schedule/urgency";
import { EMPTY_EXTRAS, type Coverage, type TodayExtras } from "./extras";
import { todaySummary } from "./summary";

type SubjectLite = Pick<Subject, "id" | "name" | "color" | "glyph">;

export interface TodayModelInput {
  now: number;
  subjects: SubjectLite[];
  exams: Pick<Exam, "id" | "subjectId" | "title" | "startsAt" | "status">[];
  deadlines: Pick<Deadline, "id" | "title" | "subjectId" | "dueAt" | "done">[];
  /** expanded occurrences, today through the next 6 days (cancelled ones are ignored) */
  occurrences: Pick<Occurrence, "id" | "subjectId" | "start" | "end" | "status">[];
  hasTimetable: boolean;
  extras?: TodayExtras;
}

export interface StripClass {
  id: string;
  title: string;
  start: number;
  end: number;
  color: string;
}

export interface DeckSubjectModel {
  id: ID;
  name: string;
  color: Subject["color"];
  glyph: string;
  line: string;
  /** 0–1 share of materials revised, or null when the subject has none yet */
  coverage: number | null;
}

export interface RailExam {
  id: ID;
  subjectId: ID;
  subject: string;
  title: string;
  /** CSS colour (subject colour) */
  color: string;
  at: number;
  size: ExamRailSize;
  urgency: Urgency;
  coverage: Coverage;
  next?: { id: ID; title: string; subjectId: ID };
}

export interface DeadlineRow {
  id: ID;
  title: string;
  subject?: string;
  color?: string;
  at: number;
  tone: Urgency;
  /** "today 18:00", "tomorrow 09:00", "Fri 20 Nov" */
  label: string;
}

export interface WeekDay {
  date: number; // start of day, epoch ms
  label: string; // "Mon 16"
  isToday: boolean;
  classes: StripClass[];
}

export interface TodayModel {
  summary: string;
  hasTimetable: boolean;
  /** today's classes */
  classes: StripClass[];
  /** deadlines due today (pins on the timeline) */
  pins: { id: ID; title: string; at: number }[];
  week: WeekDay[];
  subjects: DeckSubjectModel[];
  /** upcoming exams, soonest first */
  exams: RailExam[];
  /** the exam that puts Today into exam season (≤7 days away), if any */
  season?: RailExam;
  /** not-done deadlines still ahead, soonest first */
  deadlines: DeadlineRow[];
  overdue: DeadlineRow[];
  resume?: TodayExtras["resume"];
}

export const SEASON_DAYS = 7;

/**
 * Turn raw data into what the Today view shows. Pure: onboarding's assembly frame
 * and the live Today page call it with the same data and get identical output.
 */
export function buildTodayModel(i: TodayModelInput): TodayModel {
  const extras = i.extras ?? EMPTY_EXTRAS;
  const byId = new Map(i.subjects.map((s) => [s.id, s]));
  const dayStart = startOfDay(i.now).getTime();
  const dayEnd = endOfDay(i.now).getTime();
  const colorOf = (id?: ID) => {
    const s = id ? byId.get(id) : undefined;
    return s ? `var(--${s.color})` : "var(--accent)";
  };

  const live = i.occurrences.filter((o) => o.status !== "cancelled");
  const today = live.filter((o) => o.start >= dayStart && o.start <= dayEnd).sort((a, b) => a.start - b.start);
  const toStrip = (o: (typeof live)[number]): StripClass => ({
    id: o.id,
    title: byId.get(o.subjectId)?.name ?? "Class",
    start: o.start,
    end: o.end,
    color: colorOf(o.subjectId),
  });

  // ---- exams
  const upcomingExams = i.exams
    .filter((e) => e.status === "upcoming" && e.startsAt > i.now)
    .sort((a, b) => a.startsAt - b.startsAt);
  const exams: RailExam[] = upcomingExams.map((e) => {
    const cov = extras.examCoverage[e.id];
    return {
      id: e.id,
      subjectId: e.subjectId,
      subject: byId.get(e.subjectId)?.name ?? e.title,
      title: e.title,
      color: colorOf(e.subjectId),
      at: e.startsAt,
      size: examRailSize(e.startsAt, i.now),
      urgency: urgencyFor(e.startsAt, i.now),
      coverage: cov ? { revised: cov.revised, total: cov.total } : { revised: 0, total: 0 },
      next: cov?.next,
    };
  });
  const season = exams[0] && exams[0].at - i.now <= SEASON_DAYS * DAY ? exams[0] : undefined;

  // ---- deadlines
  const pending = i.deadlines.filter((d) => !d.done).sort((a, b) => a.dueAt - b.dueAt);
  const toRow = (d: (typeof pending)[number]): DeadlineRow => ({
    id: d.id,
    title: d.title,
    subject: d.subjectId ? byId.get(d.subjectId)?.name : undefined,
    color: d.subjectId ? colorOf(d.subjectId) : undefined,
    at: d.dueAt,
    tone: urgencyFor(d.dueAt, i.now),
    label: deadlineLabel(d.dueAt, i.now),
  });
  const deadlines = pending.filter((d) => d.dueAt > i.now).map(toRow);
  const overdue = pending.filter((d) => d.dueAt <= i.now).map(toRow);

  // ---- week (rolling 7 days from today)
  const week: WeekDay[] = Array.from({ length: 7 }, (_, n) => {
    const day = addDays(new Date(dayStart), n);
    const start = day.getTime();
    const end = endOfDay(day).getTime();
    return {
      date: start,
      label: format(day, "EEE d"),
      isToday: n === 0,
      classes: live.filter((o) => o.start >= start && o.start <= end).sort((a, b) => a.start - b.start).map(toStrip),
    };
  });

  const summary = todaySummary({
    now: i.now,
    hasTimetable: i.hasTimetable,
    classesLeft: today.filter((o) => o.start > i.now).length,
    dueToday: pending.filter((d) => d.dueAt > i.now && d.dueAt <= dayEnd).length,
    nextExam: upcomingExams[0] ? { title: upcomingExams[0].title, at: upcomingExams[0].startsAt } : undefined,
  });

  const subjects: DeckSubjectModel[] = i.subjects.map((s) => {
    const cov = extras.subjectCoverage[s.id];
    return {
      ...s,
      line: subjectLine(s.id, i.now, upcomingExams, today),
      coverage: cov && cov.total > 0 ? cov.revised / cov.total : null,
    };
  });

  return {
    summary,
    hasTimetable: i.hasTimetable,
    classes: today.map(toStrip),
    pins: pending.filter((d) => d.dueAt > i.now && d.dueAt <= dayEnd).map((d) => ({ id: d.id, title: d.title, at: d.dueAt })),
    week,
    subjects,
    exams,
    season,
    deadlines,
    overdue,
    resume: extras.resume,
  };
}

/** "today 18:00" · "tomorrow 09:00" · "Fri 20 Nov". */
export function deadlineLabel(at: number, now: number): string {
  if (isSameDay(at, now)) return `today ${formatClock(at)}`;
  const days = differenceInCalendarDays(at, now);
  if (days === 1) return `tomorrow ${formatClock(at)}`;
  if (days > 1 && days < 7) return `${format(at, "EEE")} ${formatClock(at)}`;
  return format(at, "EEE d MMM");
}

function subjectLine(
  subjectId: string,
  now: number,
  exams: Pick<Exam, "subjectId" | "startsAt">[],
  today: Pick<Occurrence, "subjectId" | "start" | "end">[],
): string {
  const exam = exams.find((e) => e.subjectId === subjectId);
  if (exam) {
    const days = differenceInCalendarDays(exam.startsAt, now);
    if (days === 0) return `exam today at ${formatClock(exam.startsAt)}`;
    if (days === 1) return "exam tomorrow";
    if (days <= 30) return `exam in ${days}d`;
  }
  const inClass = today.find((o) => o.subjectId === subjectId && o.start <= now && o.end > now);
  if (inClass) return "in class now";
  const next = today.find((o) => o.subjectId === subjectId && o.start > now);
  if (next) return `next at ${formatClock(next.start)}`;
  return "No materials yet";
}
