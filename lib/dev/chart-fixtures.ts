import type { Deadline, Exam, Material, MaterialGroup, Subject } from "@/lib/db/types";
import { buildStudyHistory } from "./demo-history";

/**
 * Fixed data for /dev/charts and its test: a few subjects with units, PDFs in every revision
 * state, two upcoming exams, a spread of deadlines and 28 days of study. All dated around one
 * fixed moment, so the charts render the same numbers every time and a test can recompute them
 * from the analytics functions.
 */
export const CHART_NOW = new Date(2026, 10, 24, 15, 0).getTime(); // Tue 24 Nov 2026, 15:00
const noon = new Date(2026, 10, 24, 12, 0).getTime();
const day = (offset: number, h = 12) => new Date(2026, 10, 24 + offset, h).getTime();

export const SEMESTER = { startDate: "2026-11-02", endDate: "2026-12-20" };

const names = ["Thermodynamics", "Data Structures", "Signals & Systems", "Engineering Maths"] as const;
export const SUBJECTS: Pick<Subject, "id" | "name" | "color">[] = names.map((name, i) => ({ id: `s${i + 1}`, name, color: (["subject-1", "subject-2", "subject-3", "subject-4"] as const)[i] }));

export const GROUPS: MaterialGroup[] = SUBJECTS.flatMap((s, si) => Array.from({ length: [4, 3, 5, 2][si] }, (_, u) => ({ id: `${s.id}g${u + 1}`, subjectId: s.id, name: `Unit ${u + 1}`, order: u + 1 })));

/** PDFs: two per unit (one in the last unit of the last subject), revised up to a different point in each subject. */
const revisedUpTo = [3, 1, 0, 2];
export const MATERIALS: Pick<Material, "id" | "subjectId" | "groupId" | "kind" | "revisionState">[] = SUBJECTS.flatMap((s, si) =>
  GROUPS.filter((g) => g.subjectId === s.id).flatMap((g, ui) =>
    [0, 1].map((k) => ({
      id: `${g.id}m${k}`,
      subjectId: s.id,
      groupId: g.id,
      kind: "pdf" as const,
      revisionState: ui < revisedUpTo[si] ? ("revised" as const) : ui === revisedUpTo[si] && k === 0 ? ("in_progress" as const) : ("none" as const),
    })),
  ),
);

export const EXAMS: Pick<Exam, "id" | "subjectId" | "title" | "startsAt" | "status" | "syllabusGroupIds">[] = [
  { id: "e1", subjectId: "s1", title: "Thermodynamics midsem", startsAt: day(3, 9), status: "upcoming", syllabusGroupIds: ["s1g1", "s1g2", "s1g3"] },
  { id: "e2", subjectId: "s2", title: "Data Structures quiz", startsAt: day(9, 14), status: "upcoming", syllabusGroupIds: [] },
  { id: "e3", subjectId: "s4", title: "Maths final (done)", startsAt: day(-30), status: "done", syllabusGroupIds: [] },
];

export const DEADLINES: Pick<Deadline, "dueAt" | "done">[] = [
  { dueAt: day(-3, 17), done: false },
  { dueAt: day(0, 9), done: false },
  { dueAt: day(0, 18), done: false },
  { dueAt: day(0, 8), done: true },
  { dueAt: day(2, 12), done: false },
  { dueAt: day(2, 16), done: false },
  { dueAt: day(5, 23), done: false },
  { dueAt: day(11, 10), done: false },
  { dueAt: day(30, 10), done: false }, // beyond the ruler
];

export const HISTORY = buildStudyHistory({ noon, days: 28, materialIds: MATERIALS.map((m) => m.id) });
