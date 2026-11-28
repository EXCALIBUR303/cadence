/**
 * The "Import from laptop" flow's rules (docs/v3/IMPORT-FLOW.md), pure so they can be unit
 * tested: which unit each staged file goes to, and what has to be written. The dialog only reads
 * files and calls the repositories with the plan this returns.
 */
import type { ID, MaterialGroup } from "@/lib/db/types";

/** A unit choice as a select value: "unsorted", "new" (a unit named in the batch), or "g:<groupId>". */
export type UnitValue = "unsorted" | "new" | `g:${string}`;

export const UNSORTED: UnitValue = "unsorted";
export const NEW_UNIT: UnitValue = "new";
export const groupValue = (id: ID): UnitValue => `g:${id}`;

export type StagedStatus = "reading" | "ready" | "rejected";

export interface StagedFile {
  key: string;
  /** the original filename */
  name: string;
  sizeBytes: number;
  status: StagedStatus;
  /** why it was left out (rejected only) */
  reason?: string;
  /** a size warning that does not stop it */
  warning?: string;
  pageCount?: number;
  title: string;
  /** null = follow the batch's unit */
  unit: UnitValue | null;
}

export interface PlanItem {
  key: string;
  title: string;
  /** "new" = the unit this import creates */
  target: { kind: "unsorted" } | { kind: "group"; id: ID } | { kind: "new" };
}

export type Plan =
  | { ok: true; items: PlanItem[]; newUnitName: string | null; reuseGroupId: ID | null }
  | { ok: false; error: string };

export const unitOf = (file: StagedFile, batch: UnitValue): UnitValue => file.unit ?? batch;

/** A name for the new unit, or an existing unit of the same name (case and spaces ignored). */
const sameName = (a: string, b: string) => a.trim().replace(/\s+/g, " ").toLowerCase() === b.trim().replace(/\s+/g, " ").toLowerCase();

/**
 * What to write. Only "ready" files are imported. A file whose chosen unit no longer exists
 * (deleted in another tab) goes to Unsorted rather than failing. When the batch's new unit has the
 * name of an existing unit, that unit is used instead of creating a twin.
 */
export function planImport(files: StagedFile[], batch: UnitValue, newUnitName: string, groups: MaterialGroup[]): Plan {
  const ready = files.filter((f) => f.status === "ready");
  if (ready.length === 0) return { ok: false, error: "There are no PDFs ready to import." };
  const untitled = ready.find((f) => !f.title.trim());
  if (untitled) return { ok: false, error: `Give ${untitled.name} a title.` };

  const usesNew = ready.some((f) => unitOf(f, batch) === NEW_UNIT);
  const name = newUnitName.trim().replace(/\s+/g, " ");
  if (usesNew && !name) return { ok: false, error: "Name the new unit." };
  const existing = usesNew ? groups.find((g) => sameName(g.name, name)) : undefined;
  const ids = new Set(groups.map((g) => g.id));

  const items: PlanItem[] = ready.map((f) => {
    const u = unitOf(f, batch);
    const title = f.title.trim().replace(/\s+/g, " ");
    if (u === NEW_UNIT) return { key: f.key, title, target: existing ? { kind: "group", id: existing.id } : { kind: "new" } };
    if (u.startsWith("g:") && ids.has(u.slice(2))) return { key: f.key, title, target: { kind: "group", id: u.slice(2) } };
    return { key: f.key, title, target: { kind: "unsorted" } };
  });
  return {
    ok: true,
    items,
    newUnitName: usesNew && !existing ? name : null,
    reuseGroupId: existing?.id ?? null,
  };
}

/** "3 PDFs added to Thermodynamics · Unit 2", "… · Unit 2 and Unsorted", or "… across 3 units". */
export function summary(count: number, subjectName: string, unitNames: string[]): string {
  const what = count === 1 ? "1 PDF" : `${count} PDFs`;
  const units = [...new Set(unitNames)];
  if (units.length <= 2) return `${what} added to ${subjectName} · ${units.join(" and ")}.`;
  return `${what} added to ${subjectName}, across ${units.length} units.`;
}
