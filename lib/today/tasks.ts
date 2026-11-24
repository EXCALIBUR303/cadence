import { differenceInCalendarDays, endOfDay, format, isSameDay, startOfDay } from "date-fns";
import type { Deadline, Exam, ID, Subject } from "@/lib/db/types";
import { formatClock } from "@/lib/schedule/format";

/**
 * Today's tasks tile (docs/v3 A3): real deadlines and exams, sorted by how soon they need you.
 * There is no priority field in Cadence, so none is invented: the chip says only what the dates say.
 * Pure, so the tile and its tests read the same numbers.
 */
export type TaskTone = "now" | "near" | "faint";
export type TaskChip = { label: string; tone: TaskTone };

export interface TaskRow {
  id: ID;
  kind: "deadline" | "exam";
  /** the words on the row: a deadline's title, or "Revise Thermodynamics" for a close exam */
  title: string;
  subjectId?: ID;
  subject?: string;
  color?: string;
  at: number;
  chip: TaskChip;
  /** an exam row opens its next PDF to revise (or the subject); a deadline row has none */
  href?: string;
  /** only a deadline can be ticked off */
  completable: boolean;
}

export interface TaskList {
  rows: TaskRow[];
  /** every task there is, before the tile's cut at `limit` */
  total: number;
}

type DeadlineLike = Pick<Deadline, "id" | "title" | "subjectId" | "dueAt" | "done">;
type ExamLike = Pick<Exam, "id" | "subjectId" | "title" | "startsAt" | "status">;
type SubjectLike = Pick<Subject, "id" | "name" | "color">;

export interface TaskInput {
  now: number;
  deadlines: DeadlineLike[];
  exams: ExamLike[];
  subjects: SubjectLike[];
  /** per exam: the next PDF still to revise */
  nextFor?: Record<ID, { id: ID; subjectId: ID } | undefined>;
  /** the day shown, when it is not today: the list is what falls on that day, read-only */
  date?: number;
  limit?: number;
}

/** An exam this close turns into a "Revise …" task. */
export const EXAM_TASK_DAYS = 3;
/** A deadline this close counts as "This week". */
export const WEEK_TASK_DAYS = 7;

const RANK = { overdue: 0, today: 1, exam: 2, week: 3, other: 4 } as const;

export function buildTasks(i: TaskInput): TaskList {
  const byId = new Map(i.subjects.map((s) => [s.id, s]));
  const limit = i.limit ?? 5;
  const colorOf = (id?: ID) => (id && byId.get(id) ? `var(--${byId.get(id)!.color})` : undefined);
  const subjectName = (id?: ID) => (id ? byId.get(id)?.name : undefined);
  const pending = i.deadlines.filter((d) => !d.done);
  const upcoming = i.exams.filter((e) => e.status === "upcoming");

  type Ranked = TaskRow & { rank: number };
  const out: Ranked[] = [];

  if (i.date !== undefined) {
    // another day: what falls on it. Nothing here can be changed from that day.
    const from = startOfDay(i.date).getTime();
    const to = endOfDay(i.date).getTime();
    for (const d of pending.filter((x) => x.dueAt >= from && x.dueAt <= to)) {
      out.push({ id: d.id, kind: "deadline", title: d.title, subjectId: d.subjectId, subject: subjectName(d.subjectId), color: colorOf(d.subjectId), at: d.dueAt, chip: { label: `Due ${formatClock(d.dueAt)}`, tone: "faint" }, completable: false, rank: RANK.other });
    }
    for (const e of upcoming.filter((x) => x.startsAt >= from && x.startsAt <= to)) {
      out.push({ id: e.id, kind: "exam", title: e.title, subjectId: e.subjectId, subject: subjectName(e.subjectId), color: colorOf(e.subjectId), at: e.startsAt, chip: { label: `Exam ${formatClock(e.startsAt)}`, tone: "near" }, completable: false, rank: RANK.exam });
    }
  } else {
    for (const d of pending) {
      const days = differenceInCalendarDays(d.dueAt, i.now);
      const [chip, rank]: [TaskChip, number] | [undefined, number] =
        d.dueAt <= i.now
          ? [{ label: "Overdue", tone: "now" }, RANK.overdue]
          : isSameDay(d.dueAt, i.now)
            ? [{ label: "Today", tone: "near" }, RANK.today]
            : days <= WEEK_TASK_DAYS
              ? [{ label: "This week", tone: "faint" }, RANK.week]
              : [undefined, RANK.other];
      if (!chip) continue;
      out.push({ id: d.id, kind: "deadline", title: d.title, subjectId: d.subjectId, subject: subjectName(d.subjectId), color: colorOf(d.subjectId), at: d.dueAt, chip, completable: true, rank });
    }
    for (const e of upcoming) {
      const days = differenceInCalendarDays(e.startsAt, i.now);
      if (e.startsAt <= i.now || days > EXAM_TASK_DAYS) continue;
      const name = subjectName(e.subjectId) ?? e.title;
      const next = i.nextFor?.[e.id];
      const label = days === 0 ? "Exam today" : days === 1 ? "Exam tomorrow" : `Exam in ${days}d`;
      out.push({
        id: e.id,
        kind: "exam",
        title: `Revise ${name}`,
        subjectId: e.subjectId,
        subject: e.title,
        color: colorOf(e.subjectId),
        at: e.startsAt,
        chip: { label, tone: "near" },
        href: next ? `/subjects/${e.subjectId}/study/${next.id}` : `/subjects/${e.subjectId}`,
        completable: false,
        rank: RANK.exam,
      });
    }
  }

  // most urgent first: overdue, today, a close exam, this week; inside a group, the soonest due time
  out.sort((a, b) => a.rank - b.rank || a.at - b.at || a.id.localeCompare(b.id));
  return { rows: out.slice(0, limit).map((r): TaskRow => ({ id: r.id, kind: r.kind, title: r.title, subjectId: r.subjectId, subject: r.subject, color: r.color, at: r.at, chip: r.chip, href: r.href, completable: r.completable })), total: out.length };
}

/** "Mon 24 Nov" for the stepper and the day banner. */
export const dayLabel = (ms: number) => format(ms, "EEE d MMM");
