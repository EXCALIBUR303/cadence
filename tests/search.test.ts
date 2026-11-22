import { describe, expect, it } from "vitest";
import type { Material, MaterialGroup, Note, Subject } from "@/lib/db/types";
import { buildSearchIndex, searchEntries } from "@/lib/search";
import { docToText, makeSnippet, normalizeText } from "@/lib/search/text";

const subject = (id: string, name: string, extra: Partial<Subject> = {}): Subject => ({
  id, semesterId: "sem", name, color: "subject-1", glyph: "book", order: 0, archived: false, createdAt: 0, updatedAt: 0, ...extra,
});
const material = (id: string, subjectId: string, title: string, groupId?: string): Material => ({
  id, subjectId, groupId, title, kind: "pdf", pageCount: 10, sizeBytes: 1, lastPage: 1, revisionState: "none", order: 0, createdAt: 0, updatedAt: 0,
});
const note = (id: string, subjectId: string, materialId: string | undefined, doc: unknown): Note => ({ id, subjectId, materialId, doc, updatedAt: 0 });
const para = (...c: unknown[]) => ({ type: "paragraph", content: c });
const t = (text: string) => ({ type: "text", text });

const subjects = [subject("s1", "Thermodynamics", { code: "ME201" }), subject("s2", "Data Structures")];
const groups: MaterialGroup[] = [{ id: "g1", subjectId: "s1", name: "Unit 4", order: 0 }];
const materials = [material("m1", "s1", "Entropy and the second law", "g1"), material("m2", "s2", "Binary trees")];
const notes = [
  note("n1", "s1", "m1", { type: "doc", content: [para(t("Clausius inequality "), { type: "pageAnchor", attrs: { page: 37 } }), para(t("Entropy of an isolated system never decreases"))] }),
  note("n2", "s2", undefined, { type: "doc", content: [para(t("Remember to revise AVL rotations"))] }),
];
const index = buildSearchIndex({ subjects, groups, materials, notes });

describe("text helpers", () => {
  it("normalises case, accents and spacing", () => {
    expect(normalizeText("  Café  Entropie ")).toBe("cafe entropie");
  });
  it("extracts text from a Tiptap doc: anchors, math, block breaks", () => {
    const doc = { type: "doc", content: [para(t("See "), { type: "pageAnchor", attrs: { page: 5 } }), para(t("then "), { type: "inlineMath", attrs: { latex: "x^2" } }), { type: "blockMath", attrs: { latex: "E=mc^2" } }, { type: "bulletList", content: [{ type: "listItem", content: [para(t("one"))] }, { type: "listItem", content: [para(t("two"))] }] }] };
    expect(docToText(doc)).toBe("See p.5 then x^2 E=mc^2 one two");
    expect(docToText(null)).toBe("");
    expect(docToText({ type: "doc" })).toBe("");
  });
  it("makes an excerpt around the match without cutting words", () => {
    const text = "The quick brown fox jumps over the lazy dog while the Clausius inequality states that heat flows";
    const s = makeSnippet(text, ["clausius"], 20)!;
    expect(s.match).toBe("Clausius");
    expect(s.before.startsWith("…")).toBe(true);
    expect(s.after.endsWith("…")).toBe(true);
    expect(`${s.before}${s.match}${s.after}`.replace(/…/g, "")).toContain("while the Clausius inequality");
    expect(makeSnippet(text, ["zzz"])).toBeUndefined();
  });
});

describe("search", () => {
  it("builds one entry per subject, material, non-empty PDF note and subject notes page", () => {
    // s1 has no subject note yet: its notes page is still findable (sn:s1)
    expect(index.map((e) => e.id).sort()).toEqual(["m:m1", "m:m2", "n:n1", "n:n2", "s:s1", "s:s2", "sn:s1"]);
    expect(index.find((e) => e.id === "m:m1")?.subtitle).toBe("Thermodynamics · Unit 4");
    expect(index.find((e) => e.id === "m:m1")?.href).toBe("/subjects/s1/study/m1");
    expect(index.find((e) => e.id === "n:n2")?.href).toBe("/subjects/s2/notes");
    expect(index.find((e) => e.id === "sn:s1")).toMatchObject({ title: "Notes: Thermodynamics", href: "/subjects/s1/notes" });
  });
  it("skips empty PDF notes and orphans; every subject keeps exactly one notes page", () => {
    const i = buildSearchIndex({
      subjects,
      groups,
      materials,
      notes: [
        note("x", "s1", undefined, { type: "doc", content: [] }),
        note("y", "gone", undefined, { type: "doc", content: [para(t("hi"))] }),
        note("z", "s1", "missing", { type: "doc", content: [para(t("hi"))] }),
        note("w", "s1", "m1", { type: "doc", content: [] }),
      ],
    });
    expect(i.filter((e) => e.kind === "note").map((e) => e.id).sort()).toEqual(["n:x", "sn:s2"]);
    expect(i.find((e) => e.id === "n:x")?.text).toBeUndefined();
  });
  it("finds a subject's notes page by name, empty or not", () => {
    expect(searchEntries(index, "notes thermo")[0].entry.id).toBe("sn:s1");
    expect(searchEntries(index, "notes data")[0].entry.id).toBe("n:n2");
  });
  it("ranks title matches above note-body matches, subjects first", () => {
    const hits = searchEntries(index, "entropy");
    expect(hits[0].entry.id).toBe("m:m1"); // in the title
    expect(hits.map((h) => h.entry.id)).toContain("n:n1"); // in a note body
    expect(hits[0].snippet).toBeUndefined();
    expect(searchEntries(index, "thermo")[0].entry.id).toBe("s:s1");
  });
  it("finds text inside notes and shows where", () => {
    const hits = searchEntries(index, "avl");
    expect(hits).toHaveLength(1);
    expect(hits[0].entry.id).toBe("n:n2");
    expect(hits[0].snippet?.match.toLowerCase()).toBe("avl");
    // page anchors are searchable as p.37
    expect(searchEntries(index, "p.37")[0].entry.id).toBe("n:n1");
  });
  it("requires every word, in any order, and ignores accents/case", () => {
    expect(searchEntries(index, "law entropy").map((h) => h.entry.id)).toContain("m:m1");
    expect(searchEntries(index, "ENTROPY zzz")).toEqual([]);
    expect(searchEntries(index, "thérmo")[0].entry.id).toBe("s:s1");
  });
  it("matches a course code and returns nothing for an empty query", () => {
    expect(searchEntries(index, "me201")[0].entry.id).toBe("s:s1");
    expect(searchEntries(index, "   ")).toEqual([]);
  });
  it("respects the limit", () => {
    expect(searchEntries(index, "e", 2)).toHaveLength(2);
  });
});
