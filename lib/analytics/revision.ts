import type { Material, MaterialGroup, Subject } from "@/lib/db/types";

export type Tally = { revised: number; inProgress: number; total: number };
export type UnitProgress = { groupId: string; name: string; tally: Tally };
export type SubjectProgress = { subjectId: string; name: string; color: string; tally: Tally; units: UnitProgress[]; /** PDFs not filed in a unit */ unsorted: Tally };
export type RevisionProgress = { overall: Tally; subjects: SubjectProgress[] };

const empty = (): Tally => ({ revised: 0, inProgress: 0, total: 0 });
function add(t: Tally, m: Pick<Material, "revisionState">): void {
  t.total++;
  if (m.revisionState === "revised") t.revised++;
  else if (m.revisionState === "in_progress") t.inProgress++;
}

/** How much of the reading is revised, per subject and per unit, and overall. PDFs only: links and notes are not revised. */
export function revisionProgress(
  subjects: Pick<Subject, "id" | "name" | "color">[],
  groups: Pick<MaterialGroup, "id" | "subjectId" | "name" | "order">[],
  materials: Pick<Material, "id" | "subjectId" | "groupId" | "kind" | "revisionState">[],
): RevisionProgress {
  const overall = empty();
  const out: SubjectProgress[] = subjects.map((s) => {
    const mine = groups.filter((g) => g.subjectId === s.id).sort((a, b) => a.order - b.order);
    const pdfs = materials.filter((m) => m.subjectId === s.id && m.kind === "pdf");
    const tally = empty();
    const unsorted = empty();
    const units: UnitProgress[] = mine.map((g) => ({ groupId: g.id, name: g.name, tally: empty() }));
    const byGroup = new Map(units.map((u) => [u.groupId, u]));
    for (const m of pdfs) {
      add(tally, m);
      add(overall, m);
      const unit = m.groupId ? byGroup.get(m.groupId) : undefined;
      add(unit ? unit.tally : unsorted, m);
    }
    return { subjectId: s.id, name: s.name, color: s.color, tally, units, unsorted };
  });
  return { overall, subjects: out };
}

/** revised / total, or null when there is nothing to revise (never a made-up 0%). */
export const ratio = (t: Tally): number | null => (t.total === 0 ? null : t.revised / t.total);
