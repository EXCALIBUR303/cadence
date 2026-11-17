import type { Material } from "@/lib/db/types";

export interface MaterialStats {
  total: number;
  revised: number;
  inProgress: number;
  /** revised / total, or null when there are no materials */
  coverage: number | null;
}

export function materialStats(materials: Pick<Material, "revisionState">[]): MaterialStats {
  const revised = materials.filter((m) => m.revisionState === "revised").length;
  const inProgress = materials.filter((m) => m.revisionState === "in_progress").length;
  return { total: materials.length, revised, inProgress, coverage: materials.length ? revised / materials.length : null };
}

/** none → in progress → revised → none: one click to cycle a material's revision state. */
export function nextRevisionState(s: Material["revisionState"]): Material["revisionState"] {
  return s === "none" ? "in_progress" : s === "in_progress" ? "revised" : "none";
}

export const REVISION_LABEL: Record<Material["revisionState"], string> = {
  none: "Not started",
  in_progress: "In progress",
  revised: "Revised",
};

/** Syllabus state of an exam: empty list = the whole subject counts. */
export function syllabusSummary(syllabusGroupIds: string[], unitCount: number): string {
  if (syllabusGroupIds.length === 0) return "Whole subject";
  return `${syllabusGroupIds.length} of ${unitCount} ${unitCount === 1 ? "unit" : "units"}`;
}
