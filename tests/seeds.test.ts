import { describe, expect, it } from "vitest";
import {
  buildSeedSubjects,
  CATALOG,
  GENERIC_SUBJECTS,
  getField,
  listDisciplines,
  seedSubjectsFor,
  subjectColorAt,
} from "@/lib/seeds/catalog";

describe("seed catalog", () => {
  it("every field × discipline (incl. broad) × year yields a sane, de-duplicated list", () => {
    for (const f of CATALOG) {
      const disciplines: Array<string | null> = [null, ...f.disciplines.map((d) => d.id)];
      for (const d of disciplines) {
        for (let year = 1; year <= f.years; year++) {
          const list = seedSubjectsFor(f.id, d, year);
          const where = `${f.id}/${d}/y${year}`;
          expect(list.length, where).toBeGreaterThanOrEqual(4);
          expect(list.length, where).toBeLessThanOrEqual(9);
          const names = list.map((x) => x.name);
          expect(new Set(names).size, `duplicates in ${where}`).toBe(names.length);
          for (const x of list) {
            expect(x.name.trim(), where).not.toBe("");
            expect(x.glyph, where).toMatch(/^[a-z]+$/);
          }
        }
      }
    }
  });

  it("curated programmes return real subjects, not the generic fallback", () => {
    const curated: Array<[Parameters<typeof seedSubjectsFor>[0], string, number[]]> = [
      ["engineering", "cse", [1, 2, 3, 4]],
      ["engineering", "ece", [1, 2, 3, 4]],
      ["engineering", "mechanical", [1, 2, 3, 4]],
      ["engineering", "civil", [1, 2, 3, 4]],
      ["architecture", "architecture", [1, 2, 3, 4, 5]],
      ["design", "product", [1, 2, 3, 4]],
      ["design", "communication", [1, 2, 3, 4]],
      ["design", "ux", [1, 2, 3, 4]],
      ["design", "gamexr", [1, 2, 3, 4]],
    ];
    for (const [field, discipline, years] of curated) {
      for (const y of years) {
        expect(seedSubjectsFor(field, discipline, y), `${field}/${discipline}/y${y}`).not.toBe(GENERIC_SUBJECTS);
      }
    }
  });

  it("year 1 of engineering/design is shared across disciplines", () => {
    expect(seedSubjectsFor("engineering", "cse", 1)).toBe(seedSubjectsFor("engineering", "civil", 1));
    expect(seedSubjectsFor("design", "ux", 1)).toBe(seedSubjectsFor("design", null, 1));
  });

  it("branch choice changes the subjects (CSE vs Mechanical, year 2)", () => {
    const cse = seedSubjectsFor("engineering", "cse", 2).map((s) => s.name);
    const mech = seedSubjectsFor("engineering", "mechanical", 2).map((s) => s.name);
    expect(cse).toContain("Data Structures");
    expect(mech).toContain("Fluid Mechanics");
    expect(cse).not.toEqual(mech);
  });

  it("'keep it broad' falls back to the field's general programme when there is one", () => {
    // Architecture's curated list lives under its general "architecture" discipline
    expect(seedSubjectsFor("architecture", null, 3)).toBe(seedSubjectsFor("architecture", "architecture", 3));
    expect(seedSubjectsFor("architecture", "interior", 2)).toBe(seedSubjectsFor("architecture", "architecture", 2));
    // Engineering has no general programme: broad year 2 stays generic
    expect(seedSubjectsFor("engineering", null, 2)).toBe(GENERIC_SUBJECTS);
  });

  it("uncurated fields and disciplines fall back to the broad generic set", () => {
    expect(seedSubjectsFor("law", null, 2)).toBe(GENERIC_SUBJECTS);
    expect(seedSubjectsFor("engineering", "aerospace", 3)).toBe(GENERIC_SUBJECTS);
    expect(seedSubjectsFor("engineering", "unknown-id", 3)).toBe(GENERIC_SUBJECTS);
    expect(seedSubjectsFor("engineering", null, 9)).toBe(GENERIC_SUBJECTS);
  });

  it("vocabulary and accent adapt to the field", () => {
    expect(getField("architecture").vocabulary).toMatchObject({ assessment: "Juries", assignment: "Sheets" });
    expect(getField("design").vocabulary.assessment).toBe("Crits");
    expect(getField("engineering").vocabulary.practical).toBe("Labs");
    expect(getField("architecture").accent).toBe("terracotta");
    expect(listDisciplines("design").map((d) => d.id)).toContain("gamexr");
  });

  it("assigns the 10 subject colours in a cycle", () => {
    expect(subjectColorAt(0)).toBe("subject-1");
    expect(subjectColorAt(9)).toBe("subject-10");
    expect(subjectColorAt(10)).toBe("subject-1");
    const colours = buildSeedSubjects("engineering", "cse", 2).map((s) => s.color);
    expect(new Set(colours).size).toBe(colours.length);
  });

  it("getField throws for an unknown id", () => {
    // @ts-expect-error deliberately invalid
    expect(() => getField("nope")).toThrow();
  });
});
