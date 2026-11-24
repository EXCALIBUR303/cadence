import { addDays, differenceInCalendarDays, endOfDay, format, isSameDay, startOfDay } from "date-fns";
import type { Deadline, Exam, ID, Subject } from "@/lib/db/types";
import type { Occurrence } from "@/lib/schedule/recurrence";
import { formatClock } from "@/lib/schedule/format";
import { DAY } from "@/lib/schedule/time";
import { examRailSize, urgencyFor, type ExamRailSize, type Urgency } from "@/lib/schedule/urgency";
import { EMPTY_EXTRAS, type Coverage, type ExamUnit, type TodayExtras, type UnitProgress } from "./extras";
import { viewSummary } from "./summary";
import { referenceNow } from "./date-view";
import { buildTasks, type TaskList } from "./tasks";
import { buildTiles, registerExtras, type RegisterExtra, type TodayTiles } from "./tiles";
import { todaySummary } from "./summary";

type SubjectLite = Pick<Subject, "id" | "name" | "color" | "glyph">;

type OccurrenceLike = Pick<Occurrence, "id" | "subjectId" | "start" | "end" | "status"> &
  Partial<Pick<Occurrence, "slotId" | "kind" | "date" | "room" | "faculty" | "batch" | "exceptionId">>;

export interface TodayModelInput {
  now: number;
  subjects: SubjectLite[];
  exams: Pick<Exam, "id" | "subjectId" | "title" | "startsAt" | "status">[];
  deadlines: (Pick<Deadline, "id" | "title" | "subjectId" | "dueAt" | "done"> & Partial<Pick<Deadline, "kind" | "notes">>)[];
  /** expanded occurrences, today through the next 6 days (cancelled ones are ignored) */
  occurrences: OccurrenceLike[];
  /** classes the student skipped (cancelled exceptions) in the same window: shown greyed out, with Undo */
  skipped?: OccurrenceLike[];
  hasTimetable: boolean;
  extras?: TodayExtras;
  /** start of another day to show read-only (`/today?date=`); the occurrences then cover that day */
  viewDate?: number;
}

export interface StripClass {
  id: string;
  subjectId: ID;
  title: string;
  start: number;
  end: number;
  color: string;
  /** timetable slot + class details, for the ribbon's popover */
  slotId?: ID;
  kind?: Occurrence["kind"];
  date?: string;
  room?: string;
  faculty?: string;
  batch?: string;
  /** "cancelled" = the student skipped it; `exceptionId` is what Undo removes */
  status?: Occurrence["status"];
  exceptionId?: ID;
}

export interface DeckSubjectModel {
  id: ID;
  name: string;
  color: Subject["color"];
  glyph: string;
  line: string;
  /** 0–1 share of materials revised, or null when the subject has none yet */
  coverage: number | null;
  /** units in order with revised/total (empty until the subject has units) */
  units: UnitProgress[];
  /** the next class this week (today included) and the nearest upcoming exam */
  nextClass?: { at: number; room?: string };
  exam?: { id: ID; title: string; at: number };
  lastStudiedAt?: number;
  /** the PDF and page to Resume from */
  resume?: { materialId: ID; title: string; page: number };
  /** the soonest deadline not yet done, if any */
  nextDeadline?: { id: ID; title: string; at: number };
  /** the PDF to study next and the three last touched */
  materials?: RegisterExtra;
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
  /** the units in the exam's scope, in order, for the card's ticks (empty when the subject has none) */
  units: ExamUnit[];
}

export interface DeadlineRow {
  id: ID;
  title: string;
  kind?: Deadline["kind"];
  /** the student's note on it, shown in its popover */
  notes?: string;
  subjectId?: ID;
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
  /** set when another day is shown: read-only, with no Now, no sun and no editing */
  viewing?: { date: number };
  /** the instant the day's ribbon and dial measure against (the real now on today) */
  refNow: number;
  /** Today's tasks tile: real deadlines and exams, most urgent first */
  tasks: TaskList;
  tiles: TodayTiles;
  hasTimetable: boolean;
  /** today's classes */
  classes: StripClass[];
  /** deadlines due today (pins on the timeline) */
  pins: { id: ID; title: string; at: number }[];
  week: WeekDay[];
  subjects: DeckSubjectModel[];
  /** upcoming exams, soonest first */
  exams: RailExam[];
  /** exams in the next 14 days, soonest first: what the exam card's stepper cycles through */
  examsSoon: RailExam[];
  /** the exam that puts Today into exam season (≤7 days away), if any */
  season?: RailExam;
  /** not-done deadlines still ahead, soonest first */
  deadlines: DeadlineRow[];
  overdue: DeadlineRow[];
  resume?: TodayExtras["resume"];
}

export const SEASON_DAYS = 7;
/** The exam card's stepper reaches this far ahead. */
export const EXAMS_SOON_DAYS = 14;

/**
 * Turn raw data into what the Today view shows. Pure: onboarding's assembly frame
 * and the live Today page call it with the same data and get identical output.
 */
export function buildTodayModel(i: TodayModelInput): TodayModel {
  const extras = i.extras ?? EMPTY_EXTRAS;
  const byId = new Map(i.subjects.map((s) => [s.id, s]));
  const dayStart = startOfDay(i.viewDate ?? i.now).getTime();
  const dayEnd = endOfDay(i.viewDate ?? i.now).getTime();
  const colorOf = (id?: ID) => {
    const s = id ? byId.get(id) : undefined;
    return s ? `var(--${s.color})` : "var(--accent)";
  };

  const live = i.occurrences.filter((o) => o.status !== "cancelled");
  const today = live.filter((o) => o.start >= dayStart && o.start <= dayEnd).sort((a, b) => a.start - b.start);
  // skipped classes stay on the ribbon (greyed, with Undo) but never count as "classes left", lines or reminders
  const skipped = (i.skipped ?? []).filter((o) => o.status === "cancelled");
  const shownToday = [...today, ...skipped.filter((o) => o.start >= dayStart && o.start <= dayEnd)].sort((a, b) => a.start - b.start);
  const toStrip = (o: (typeof live)[number]): StripClass => ({
    id: o.id,
    subjectId: o.subjectId,
    title: byId.get(o.subjectId)?.name ?? "Class",
    start: o.start,
    end: o.end,
    color: colorOf(o.subjectId),
    slotId: o.slotId,
    kind: o.kind,
    date: o.date,
    room: o.room,
    faculty: o.faculty,
    batch: o.batch,
    status: o.status,
    exceptionId: o.exceptionId,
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
      units: extras.examUnits[e.id] ?? [],
    };
  });
  const season = exams[0] && exams[0].at - i.now <= SEASON_DAYS * DAY ? exams[0] : undefined;

  // ---- deadlines
  const pending = i.deadlines.filter((d) => !d.done).sort((a, b) => a.dueAt - b.dueAt);
  const toRow = (d: (typeof pending)[number]): DeadlineRow => ({
    id: d.id,
    title: d.title,
    kind: d.kind,
    notes: d.notes,
    subjectId: d.subjectId,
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
      classes: [...live, ...skipped].filter((o) => o.start >= start && o.start <= end).sort((a, b) => a.start - b.start).map(toStrip),
    };
  });

  const summary =
    i.viewDate !== undefined
      ? viewSummary({
          date: i.viewDate,
          now: i.now,
          hasTimetable: i.hasTimetable,
          classes: today.length,
          due: pending.filter((d) => d.dueAt >= dayStart && d.dueAt <= dayEnd).length,
          exams: upcomingExams.filter((e) => e.startsAt >= dayStart && e.startsAt <= dayEnd).length,
        })
      : todaySummary({
          now: i.now,
          hasTimetable: i.hasTimetable,
          classesLeft: today.filter((o) => o.start > i.now).length,
          dueToday: pending.filter((d) => d.dueAt > i.now && d.dueAt <= dayEnd).length,
          nextExam: upcomingExams[0] ? { title: upcomingExams[0].title, at: upcomingExams[0].startsAt } : undefined,
        });

  const nextFor: Record<ID, { id: ID; subjectId: ID } | undefined> = {};
  for (const e of upcomingExams) nextFor[e.id] = extras.examCoverage[e.id]?.next;
  const tasks = buildTasks({ now: i.now, deadlines: i.deadlines, exams: i.exams, subjects: i.subjects, nextFor, date: i.viewDate });
  const tiles = buildTiles({ now: i.now, subjects: i.subjects, tiles: extras.tiles });

  const reg = registerExtras(extras.tiles, i.subjects.map((s) => s.id));
  const subjects: DeckSubjectModel[] = i.subjects.map((s) => {
    const cov = extras.subjectCoverage[s.id];
    const nextOcc = live.filter((o) => o.subjectId === s.id && o.end > i.now).sort((a, b) => a.start - b.start)[0];
    const exam = upcomingExams.find((e) => e.subjectId === s.id);
    const lastStudiedAt = extras.lastStudied[s.id];
    return {
      ...s,
      line: subjectLine(s.id, i.now, upcomingExams, today, { next: nextOcc?.start, lastStudiedAt }),
      coverage: cov && cov.total > 0 ? cov.revised / cov.total : null,
      units: extras.subjectUnits[s.id] ?? [],
      nextClass: nextOcc ? { at: nextOcc.start, room: nextOcc.room } : undefined,
      exam: exam ? { id: exam.id, title: exam.title, at: exam.startsAt } : undefined,
      lastStudiedAt,
      resume: extras.resumeBySubject[s.id],
      nextDeadline: (() => {
        const d = pending.find((x) => x.subjectId === s.id && x.dueAt > i.now);
        return d ? { id: d.id, title: d.title, at: d.dueAt } : undefined;
      })(),
      materials: reg[s.id],
    };
  });

  return {
    summary,
    viewing: i.viewDate !== undefined ? { date: i.viewDate } : undefined,
    refNow: referenceNow(i.viewDate, i.now),
    tasks,
    tiles,
    hasTimetable: i.hasTimetable,
    classes: shownToday.map(toStrip),
    pins: pending.filter((d) => d.dueAt > i.now && d.dueAt <= dayEnd).map((d) => ({ id: d.id, title: d.title, at: d.dueAt })),
    week,
    subjects,
    exams,
    examsSoon: exams.filter((e) => e.at - i.now <= EXAMS_SOON_DAYS * DAY),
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
  more: { next?: number; lastStudiedAt?: number } = {},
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
  if (more.next) return `next class ${format(more.next, "EEE")} ${formatClock(more.next)}`;
  if (more.lastStudiedAt) return lastStudiedLine(more.lastStudiedAt, now);
  return "No materials yet";
}

/** "studied today" · "studied yesterday" · "last studied 3 days ago". */
export function lastStudiedLine(at: number, now: number): string {
  const days = differenceInCalendarDays(now, at);
  if (days <= 0) return "studied today";
  if (days === 1) return "studied yesterday";
  return `last studied ${days} days ago`;
}
