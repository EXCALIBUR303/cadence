import type { Exam, Material, MaterialGroup } from "@/lib/db/types";
import { examScope } from "@/lib/today/extras";
import { calendarDays } from "./time";
import type { Tally } from "./revision";

export type ExamUnitReadiness = { groupId: string; name: string; revised: number; total: number };
export type ExamReadiness = {
  examId: string;
  subjectId: string;
  title: string;
  startsAt: number;
  daysLeft: number;
  /** revised / total of the exam's syllabus, null when it has no PDFs yet */
  coverage: number | null;
  tally: Tally;
  units: ExamUnitReadiness[];
};

/**
 * For every upcoming exam: how much of its syllabus is revised and how many days are left. The
 * syllabus is chosen the same way Today's exam card chooses it (`examScope`): the units the exam
 * covers, or the whole subject while none are chosen, so the two screens can never disagree.
 */
export function examReadiness(
  exams: Pick<Exam, "id" | "subjectId" | "title" | "startsAt" | "status" | "syllabusGroupIds">[],
  groups: Pick<MaterialGroup, "id" | "subjectId" | "name" | "order">[],
  materials: Pick<Material, "id" | "subjectId" | "groupId" | "revisionState">[],
  now: number,
): ExamReadiness[] {
  return exams
    .filter((e) => e.status === "upcoming" && e.startsAt > now)
    .sort((a, b) => a.startsAt - b.startsAt)
    .map((e) => {
      const mine = materials.filter((m) => m.subjectId === e.subjectId);
      const scope = examScope(e, mine);
      const tally: Tally = {
        revised: scope.filter((m) => m.revisionState === "revised").length,
        inProgress: scope.filter((m) => m.revisionState === "in_progress").length,
        total: scope.length,
      };
      const units = groups
        .filter((g) => g.subjectId === e.subjectId && (e.syllabusGroupIds.length === 0 || e.syllabusGroupIds.includes(g.id)))
        .sort((a, b) => a.order - b.order)
        .map((g) => {
          const inUnit = mine.filter((m) => m.groupId === g.id);
          return { groupId: g.id, name: g.name, revised: inUnit.filter((m) => m.revisionState === "revised").length, total: inUnit.length };
        });
      return { examId: e.id, subjectId: e.subjectId, title: e.title, startsAt: e.startsAt, daysLeft: Math.max(0, calendarDays(now, e.startsAt)), coverage: tally.total ? tally.revised / tally.total : null, tally, units };
    });
}
