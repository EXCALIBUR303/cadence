import { describe, expect, it } from "vitest";
import type { MaterialGroup } from "@/lib/db/types";
import { NEW_UNIT, UNSORTED, groupValue, planImport, summary, type StagedFile } from "@/lib/materials/import-plan";

const group = (id: string, name: string): MaterialGroup => ({ id, subjectId: "s1", name, order: 0 });
const file = (key: string, patch: Partial<StagedFile> = {}): StagedFile => ({
  key,
  name: `${key}.pdf`,
  sizeBytes: 1000,
  status: "ready",
  pageCount: 3,
  title: key,
  unit: null,
  ...patch,
});

describe("planImport", () => {
  const groups = [group("g1", "Unit 1"), group("g2", "Unit 2")];

  it("sends every ready file to the batch unit", () => {
    const plan = planImport([file("a"), file("b")], groupValue("g2"), "", groups);
    expect(plan.ok && plan.items.map((i) => i.target)).toEqual([
      { kind: "group", id: "g2" },
      { kind: "group", id: "g2" },
    ]);
  });

  it("leaves out reading and rejected files", () => {
    const plan = planImport([file("a"), file("b", { status: "rejected" }), file("c", { status: "reading" })], UNSORTED, "", groups);
    expect(plan.ok && plan.items.map((i) => i.key)).toEqual(["a"]);
  });

  it("honours a per-file override", () => {
    const plan = planImport([file("a"), file("b", { unit: groupValue("g1") })], UNSORTED, "", groups);
    expect(plan.ok && plan.items.map((i) => i.target.kind)).toEqual(["unsorted", "group"]);
  });

  it("creates the new unit once, only when a file uses it", () => {
    const plan = planImport([file("a"), file("b")], NEW_UNIT, "  Unit   3 ", groups);
    expect(plan).toMatchObject({ ok: true, newUnitName: "Unit 3", reuseGroupId: null });
    expect(plan.ok && plan.items.every((i) => i.target.kind === "new")).toBe(true);
    const unused = planImport([file("a", { unit: UNSORTED })], NEW_UNIT, "Unit 3", groups);
    expect(unused).toMatchObject({ ok: true, newUnitName: null });
  });

  it("reuses an existing unit with the same name instead of making a twin", () => {
    const plan = planImport([file("a")], NEW_UNIT, "unit 2", groups);
    expect(plan).toMatchObject({ ok: true, newUnitName: null, reuseGroupId: "g2" });
    expect(plan.ok && plan.items[0].target).toEqual({ kind: "group", id: "g2" });
  });

  it("refuses a missing unit name, an empty title, and an empty batch", () => {
    expect(planImport([file("a")], NEW_UNIT, " ", groups)).toEqual({ ok: false, error: "Name the new unit." });
    expect(planImport([file("a", { title: "  " })], UNSORTED, "", groups)).toEqual({ ok: false, error: "Give a.pdf a title." });
    expect(planImport([file("a", { status: "rejected" })], UNSORTED, "", groups)).toMatchObject({ ok: false });
  });

  it("falls back to Unsorted when a chosen unit was deleted meanwhile", () => {
    const plan = planImport([file("a")], groupValue("gone"), "", groups);
    expect(plan.ok && plan.items[0].target).toEqual({ kind: "unsorted" });
  });

  it("tidies titles", () => {
    const plan = planImport([file("a", { title: "  Entropy   notes " })], UNSORTED, "", groups);
    expect(plan.ok && plan.items[0].title).toBe("Entropy notes");
  });
});

describe("summary", () => {
  it("names one unit, or counts several", () => {
    expect(summary(1, "Thermo", ["Unit 2"])).toBe("1 PDF added to Thermo · Unit 2.");
    expect(summary(3, "Thermo", ["Unit 2", "Unit 2", "Unsorted"])).toBe("3 PDFs added to Thermo · Unit 2 and Unsorted.");
    expect(summary(3, "Thermo", ["Unit 1", "Unit 2", "Unsorted"])).toBe("3 PDFs added to Thermo, across 3 units.");
  });
});
