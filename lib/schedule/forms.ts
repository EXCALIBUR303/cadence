import type { Deadline, DeadlineKind, Exam, ExamKind, ISODate, Semester } from "@/lib/db/types";
import { isHHmm } from "./grid";
import { atTime, parseISODate, toISODate } from "./time";

/**
 * Validation + conversion for the Schedule screen's forms. Pure: the dialogs hold
 * plain strings (what <input type="date|time"> gives), these turn them into rows or
 * into a message the student can act on.
 */

export type Result<T> = { ok: true; value: T } | { ok: false; error: string; field?: string };

const isISO = (v: string): v is ISODate => /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(parseISODate(v).getTime()) && toISODate(parseISODate(v)) === v;

export const EXAM_KINDS: readonly ExamKind[] = ["midterm", "final", "quiz", "viva", "jury", "practical"];
export const DEADLINE_KINDS: readonly DeadlineKind[] = ["assignment", "submission", "lab_record", "project", "other"];
export const KIND_LABEL: Record<string, string> = {
  midterm: "Midsem",
  final: "Final",
  quiz: "Quiz",
  viva: "Viva",
  jury: "Jury",
  practical: "Practical",
  assignment: "Assignment",
  submission: "Submission",
  lab_record: "Lab record",
  project: "Project",
  other: "Other",
};

export interface ExamForm {
  subjectId: string;
  title: string;
  kind: ExamKind;
  date: string;
  time: string;
  durationMin: string;
  venue: string;
  syllabusGroupIds: string[];
}

export function examToForm(e: Exam): ExamForm {
  const d = new Date(e.startsAt);
  return {
    subjectId: e.subjectId,
    title: e.title,
    kind: e.kind,
    date: toISODate(d),
    time: `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`,
    durationMin: e.durationMin ? String(e.durationMin) : "",
    venue: e.venue ?? "",
    syllabusGroupIds: e.syllabusGroupIds,
  };
}

export function emptyExamForm(subjectId: string, now: number): ExamForm {
  const d = new Date(now + 7 * 86_400_000);
  return { subjectId, title: "Midsem", kind: "midterm", date: toISODate(d), time: "10:00", durationMin: "120", venue: "", syllabusGroupIds: [] };
}

export function parseExamForm(f: ExamForm): Result<Omit<Exam, "id" | "status">> {
  const title = f.title.trim();
  if (!f.subjectId) return { ok: false, error: "Pick the subject this exam is for.", field: "subjectId" };
  if (!title) return { ok: false, error: "Give the exam a name, like “Midsem”.", field: "title" };
  if (!isISO(f.date)) return { ok: false, error: "Pick the exam date.", field: "date" };
  if (!isHHmm(f.time)) return { ok: false, error: "Pick the start time.", field: "time" };
  let durationMin: number | undefined;
  if (f.durationMin.trim()) {
    const n = Number(f.durationMin);
    if (!Number.isInteger(n) || n < 5 || n > 600) return { ok: false, error: "Duration should be 5–600 minutes.", field: "durationMin" };
    durationMin = n;
  }
  return {
    ok: true,
    value: {
      subjectId: f.subjectId,
      title,
      kind: f.kind,
      startsAt: atTime(f.date, f.time),
      durationMin,
      venue: f.venue.trim() || undefined,
      syllabusGroupIds: f.syllabusGroupIds,
    },
  };
}

export interface DeadlineForm {
  subjectId: string; // "" = none
  title: string;
  kind: DeadlineKind;
  date: string;
  time: string;
  notes: string;
}

export function deadlineToForm(d: Deadline): DeadlineForm {
  const at = new Date(d.dueAt);
  return {
    subjectId: d.subjectId ?? "",
    title: d.title,
    kind: d.kind,
    date: toISODate(at),
    time: `${String(at.getHours()).padStart(2, "0")}:${String(at.getMinutes()).padStart(2, "0")}`,
    notes: d.notes ?? "",
  };
}

export function emptyDeadlineForm(subjectId: string, now: number): DeadlineForm {
  const d = new Date(now + 3 * 86_400_000);
  return { subjectId, title: "", kind: "assignment", date: toISODate(d), time: "23:59", notes: "" };
}

export function parseDeadlineForm(f: DeadlineForm): Result<Omit<Deadline, "id" | "done" | "doneAt">> {
  const title = f.title.trim();
  if (!title) return { ok: false, error: "What’s due? Give it a short name.", field: "title" };
  if (!isISO(f.date)) return { ok: false, error: "Pick the due date.", field: "date" };
  if (!isHHmm(f.time)) return { ok: false, error: "Pick the due time.", field: "time" };
  return {
    ok: true,
    value: {
      subjectId: f.subjectId || undefined,
      title,
      kind: f.kind,
      dueAt: atTime(f.date, f.time),
      notes: f.notes.trim() || undefined,
    },
  };
}

export interface SemesterForm {
  label: string;
  startDate: string;
  endDate: string;
  weekRotation: Semester["weekRotation"];
  firstWeekType: Semester["firstWeekType"];
}

export const semesterToForm = (s: Semester): SemesterForm => ({
  label: s.label,
  startDate: s.startDate,
  endDate: s.endDate,
  weekRotation: s.weekRotation,
  firstWeekType: s.firstWeekType,
});

export function parseSemesterForm(f: SemesterForm): Result<Pick<Semester, "label" | "startDate" | "endDate" | "weekRotation" | "firstWeekType">> {
  const label = f.label.trim();
  if (!label) return { ok: false, error: "Name the semester, like “Sem 5”.", field: "label" };
  if (!isISO(f.startDate)) return { ok: false, error: "Pick the first day of the semester.", field: "startDate" };
  if (!isISO(f.endDate)) return { ok: false, error: "Pick the last day of the semester.", field: "endDate" };
  if (f.endDate <= f.startDate) return { ok: false, error: "The semester has to end after it starts.", field: "endDate" };
  return { ok: true, value: { label, startDate: f.startDate, endDate: f.endDate, weekRotation: f.weekRotation, firstWeekType: f.firstWeekType } };
}

/** A holiday must be a real date; duplicates are ignored by the repo. */
export function parseHoliday(value: string): Result<ISODate> {
  return isISO(value) ? { ok: true, value } : { ok: false, error: "Pick a date." };
}

/** Ranges like "Diwali break": every date from..to inclusive (max 60 days to catch typos). */
export function holidayRange(from: string, to: string): Result<ISODate[]> {
  if (!isISO(from) || !isISO(to)) return { ok: false, error: "Pick both dates." };
  if (to < from) return { ok: false, error: "The last day comes before the first." };
  const out: ISODate[] = [];
  const d = parseISODate(from);
  const end = parseISODate(to);
  while (d <= end) {
    out.push(toISODate(d));
    d.setDate(d.getDate() + 1);
    if (out.length > 60) return { ok: false, error: "That’s more than 60 days. Add shorter breaks." };
  }
  return { ok: true, value: out };
}

/** Group dates into runs of consecutive days, for display: "7–9 Nov". */
export function groupConsecutive(dates: string[]): Array<{ from: string; to: string; days: string[] }> {
  const sorted = [...new Set(dates)].sort();
  const out: Array<{ from: string; to: string; days: string[] }> = [];
  for (const d of sorted) {
    const last = out[out.length - 1];
    if (last) {
      const prev = parseISODate(last.to);
      prev.setDate(prev.getDate() + 1);
      if (toISODate(prev) === d) {
        last.to = d;
        last.days.push(d);
        continue;
      }
    }
    out.push({ from: d, to: d, days: [d] });
  }
  return out;
}
