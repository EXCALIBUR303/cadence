import { getSchema } from "@tiptap/core";
import { Node as PMNode } from "@tiptap/pm/model";
import { describe, expect, it } from "vitest";
import { EditorBridge, buildExtensions } from "@/components/study/notes-extensions";
import { docToText } from "@/lib/search/text";
import {
  anchorOptions,
  anchorTarget,
  anchorView,
  anchoredPages,
  anchorsByMaterial,
  parseAnchorQuery,
  type AnchorPdf,
} from "@/lib/study/anchors";
import { useStudyEntry } from "@/lib/study/return";
import { filterSlash } from "@/lib/study/slash";

const para = (...c: unknown[]) => ({ type: "paragraph", content: c });
const t = (text: string) => ({ type: "text", text });
const anchor = (attrs: Record<string, unknown>) => ({ type: "pageAnchor", attrs });

/** A note exactly as Study Mode stored it before stage 5: anchors carry only `page` (and `y`). */
const OLD_NOTE = {
  type: "doc",
  content: [
    para(t("Clausius inequality "), anchor({ page: 37 })),
    { type: "blockquote", content: [para(t("“Entropy never decreases” "), anchor({ page: 4, y: 312.5 }))] },
  ],
};

const pdfs: AnchorPdf[] = [
  { id: "m1", title: "Lecture 4: Entropy", pageCount: 60, lastPage: 12 },
  { id: "m2", title: "Tutorial sheet 2", pageCount: 8, lastPage: 1 },
  { id: "m3", title: "Second law, worked examples", pageCount: 30, lastPage: 30 },
];

describe("page anchors: old notes keep working", () => {
  const schema = getSchema(buildExtensions(new EditorBridge()));
  const doc = PMNode.fromJSON(schema, OLD_NOTE);
  const anchors: PMNode[] = [];
  doc.descendants((n) => {
    if (n.type.name === "pageAnchor") anchors.push(n);
  });

  it("a stored page-only document loads in today's schema, with no PDF attached", () => {
    expect(() => doc.check()).not.toThrow();
    expect(anchors.map((a) => a.attrs)).toEqual([
      { page: 37, y: null, materialId: null, title: null },
      { page: 4, y: 312.5, materialId: null, title: null },
    ]);
  });

  it("renders and behaves as before: ↗p.37, 'Go to page 37', scrolls this PDF", () => {
    const [tag, attrs, label] = schema.nodes.pageAnchor.spec.toDOM!(anchors[0]) as [string, Record<string, unknown>, string];
    expect(tag).toBe("span");
    expect(label).toBe("↗p.37");
    expect(attrs["aria-label"]).toBe("Go to page 37");
    expect(attrs["data-page-anchor"]).toBe(37);
    expect(attrs["data-material-id"]).toBeUndefined();
    expect(anchorTarget(anchors[1].attrs)).toEqual({ kind: "page", page: 4, y: 312.5 });
    expect(anchorTarget(anchors[1].attrs, "any-open-pdf")).toEqual({ kind: "page", page: 4, y: 312.5 });
  });

  it("is still found by its page in search, and still listed as a noted page", () => {
    expect(docToText(OLD_NOTE)).toContain("p.37");
    expect(anchoredPages(OLD_NOTE)).toEqual([4, 37]);
    expect(anchorsByMaterial(OLD_NOTE).size).toBe(0);
  });

  it("round-trips: what the editor saves is what it loaded (plus the empty new attributes)", () => {
    const again = PMNode.fromJSON(schema, doc.toJSON());
    expect(again.eq(doc)).toBe(true);
  });
});

describe("cross-PDF anchors", () => {
  const schema = getSchema(buildExtensions(new EditorBridge(), { crossPdf: true }));

  it("open the other PDF; an anchor to the open PDF just scrolls", () => {
    expect(anchorTarget({ page: 12, materialId: "m1" })).toEqual({ kind: "pdf", materialId: "m1", page: 12, y: undefined });
    expect(anchorTarget({ page: 12, materialId: "m1" }, "m1")).toEqual({ kind: "page", page: 12, y: undefined });
    expect(anchorTarget({ page: 0, materialId: "" })).toEqual({ kind: "page", page: 1, y: undefined });
  });

  it("show the PDF's live title, the stored one while unknown, and say when the PDF is gone", () => {
    const attrs = { page: 12, materialId: "m1", title: "Lecture 4" };
    expect(anchorView(attrs, "Lecture 4: Entropy")).toEqual({ label: "↗ Lecture 4: Entropy · p.12", ariaLabel: "Lecture 4: Entropy · p.12, open in Study Mode", missing: false });
    expect(anchorView(attrs).label).toBe("↗ Lecture 4 · p.12");
    expect(anchorView(attrs, null)).toMatchObject({ missing: true, label: "↗ Lecture 4 · p.12" });
    expect(anchorView(attrs, null).ariaLabel).toMatch(/no longer on this device/);
  });

  it("render with their PDF id and title in the DOM", () => {
    const node = schema.nodes.pageAnchor.create({ page: 12, materialId: "m1", title: "Lecture 4" });
    const [, attrs, title, page] = schema.nodes.pageAnchor.spec.toDOM!(node) as [string, Record<string, unknown>, [string, unknown, string], [string, unknown, string]];
    // two parts, so CSS can cut a long title and keep the page
    expect(`${title[2]}${page[2]}`).toBe("↗ Lecture 4 · p.12");
    expect(page[2]).toBe(" · p.12");
    expect(attrs["data-material-id"]).toBe("m1");
    expect(attrs["data-title"]).toBe("Lecture 4");
    expect(String(attrs.class)).toContain("is-pdf");
  });

  it("are grouped per PDF and kept out of a material's own page list", () => {
    const doc = { type: "doc", content: [para(anchor({ page: 12, materialId: "m1", title: "L4" }), anchor({ page: 3, materialId: "m1", title: "L4" }), anchor({ page: 12, materialId: "m1" }), anchor({ page: 2, materialId: "m2" }), anchor({ page: 9 }))] };
    expect(Object.fromEntries(anchorsByMaterial(doc))).toEqual({ m1: [3, 12], m2: [2] });
    expect(anchoredPages(doc)).toEqual([9]); // only the page-only one belongs to "this PDF"
    expect(anchoredPages(doc, "m1")).toEqual([3, 9, 12]); // m1's own notes also own m1's anchors
  });

  it("are searchable by the PDF's title", () => {
    expect(docToText({ type: "doc", content: [para(t("see"), anchor({ page: 12, materialId: "m1", title: "Lecture 4" }))] })).toBe("see Lecture 4 p.12");
  });
});

describe("the @ menu", () => {
  it("reads words and a p12 page from the query", () => {
    expect(parseAnchorQuery("lec p12")).toEqual({ words: ["lec"], page: 12 });
    expect(parseAnchorQuery("  Lecture  P.7 ")).toEqual({ words: ["lecture"], page: 7 });
    expect(parseAnchorQuery("sheet 2")).toEqual({ words: ["sheet", "2"], page: undefined });
  });

  it("lists every PDF at the page last read when nothing is typed", () => {
    expect(anchorOptions(pdfs, "").map((o) => o.label)).toEqual(["Lecture 4: Entropy · p.12", "Tutorial sheet 2 · p.1", "Second law, worked examples · p.30"]);
  });

  it("filters by every word, title starts first, and clamps the page", () => {
    expect(anchorOptions(pdfs, "entropy").map((o) => o.materialId)).toEqual(["m1"]);
    expect(anchorOptions(pdfs, "s").map((o) => o.materialId)).toEqual(["m3", "m2"]); // "Second…" starts with s; "sheet" is a later word
    expect(anchorOptions(pdfs, "t").map((o) => o.materialId)).toEqual(["m2", "m1"]); // "Tutorial" starts with t; "Lecture" only contains one
    expect(anchorOptions(pdfs, "sheet p99")[0]).toMatchObject({ materialId: "m2", page: 8 });
    expect(anchorOptions(pdfs, "p0")[0].page).toBe(1);
    expect(anchorOptions(pdfs, "nothing like this")).toEqual([]);
    expect(anchorOptions(pdfs, "one two three four five six seven")).toEqual([]); // a sentence, not a search
  });

  it("the / menu's anchor item becomes 'Link a PDF page' on the subject notes page", () => {
    expect(filterSlash("page")[0].title).toBe("Page anchor");
    expect(filterSlash("page", { crossPdf: true })[0]).toMatchObject({ id: "anchor", title: "Link a PDF page" });
    expect(filterSlash("", { crossPdf: true })).toHaveLength(filterSlash("").length);
  });
});

describe("opening Study Mode at a page", () => {
  it("hands the entry to that material once (a repeat ask right away gets the same one)", () => {
    const s = useStudyEntry.getState();
    s.open({ materialId: "m1", page: 12, from: "/subjects/s1/notes" });
    expect(useStudyEntry.getState().take("m2")).toBeNull();
    expect(useStudyEntry.getState().take("m1")).toMatchObject({ page: 12, from: "/subjects/s1/notes" });
    expect(useStudyEntry.getState().entry).toBeNull();
    expect(useStudyEntry.getState().take("m1")?.page).toBe(12); // Strict Mode's second effect run
  });
});
