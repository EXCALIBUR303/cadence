import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import { CadenceDB } from "@/lib/db/schema";
import { makeSamplePdf } from "@/lib/dev/sample-pdf";
import {
  UNSORTED,
  buildBoard,
  findContainer,
  moveGroup,
  moveItemAcross,
  sameBoard,
  settleWithin,
  toLayout,
  type Board,
} from "@/lib/materials/board";
import { MAX_BYTES, WARN_BYTES, checkFile, hasPdfHeader, titleFromFilename } from "@/lib/materials/ingest";
import { createRepositories, type Repositories } from "@/lib/repositories/create";

const mat = (id: string, order: number, groupId?: string) =>
  ({ id, order, groupId, subjectId: "s", title: id, kind: "pdf", pageCount: 1, sizeBytes: 1, lastPage: 1, revisionState: "none", createdAt: 0, updatedAt: 0 }) as const;
const grp = (id: string, order: number) => ({ id, order, subjectId: "s", name: id });

describe("board reducer", () => {
  const board = (): Board =>
    buildBoard([grp("u2", 1), grp("u1", 0)], [mat("a", 0, "u1"), mat("b", 1, "u1"), mat("c", 0, "u2"), mat("d", 0), mat("orphan", 1, "gone")]);

  it("builds units in order, with loose and orphaned materials in Unsorted", () => {
    const b = board();
    expect(b.groups).toEqual(["u1", "u2"]);
    expect(b.items).toEqual({ [UNSORTED]: ["d", "orphan"], u1: ["a", "b"], u2: ["c"] });
    expect(findContainer(b, "b")).toBe("u1");
    expect(findContainer(b, "u2")).toBe("u2");
    expect(findContainer(b, "nope")).toBeUndefined();
  });

  it("moves a material across units at the hovered position, or appends on a container", () => {
    const b = board();
    expect(moveItemAcross(b, "d", "b").items).toMatchObject({ [UNSORTED]: ["orphan"], u1: ["a", "d", "b"] });
    expect(moveItemAcross(b, "d", "b", true).items.u1).toEqual(["a", "b", "d"]);
    expect(moveItemAcross(b, "a", "u2").items).toMatchObject({ u1: ["b"], u2: ["c", "a"] });
    // same container, unknown ids → untouched (same reference)
    expect(moveItemAcross(b, "a", "b")).toBe(b);
    expect(moveItemAcross(b, "zzz", "u2")).toBe(b);
  });

  it("settles a reorder within one unit and ignores container drops", () => {
    const b = board();
    expect(settleWithin(b, "a", "b").items.u1).toEqual(["b", "a"]);
    expect(settleWithin(b, "a", "u1")).toBe(b);
    expect(settleWithin(b, "a", "c")).toBe(b); // different containers: handled by moveItemAcross
  });

  it("reorders units and produces a layout payload (Unsorted first)", () => {
    const b = moveGroup(board(), "u2", "u1");
    expect(b.groups).toEqual(["u2", "u1"]);
    expect(moveGroup(b, "u2", "u2")).toBe(b);
    expect(toLayout(b)).toEqual([
      { groupId: undefined, ids: ["d", "orphan"] },
      { groupId: "u2", ids: ["c"] },
      { groupId: "u1", ids: ["a", "b"] },
    ]);
    expect(sameBoard(board(), board())).toBe(true);
    expect(sameBoard(board(), b)).toBe(false);
  });
});

describe("ingest rules", () => {
  const f = (name: string, size: number, type = "application/pdf") => ({ name, size, type });
  it("accepts PDFs, warns when large, refuses empty/oversized/non-PDF", () => {
    expect(checkFile(f("a.pdf", 1000))).toEqual({ ok: true });
    expect(checkFile(f("scan.PDF", 10, ""))).toEqual({ ok: true }); // type missing, extension wins
    expect(checkFile(f("big.pdf", WARN_BYTES + 1))).toMatchObject({ ok: true, warning: expect.stringContaining("slowly") });
    expect(checkFile(f("huge.pdf", MAX_BYTES + 1))).toMatchObject({ ok: false, reason: expect.stringContaining("limit") });
    expect(checkFile(f("empty.pdf", 0))).toMatchObject({ ok: false });
    expect(checkFile(f("notes.docx", 100, "application/msword"))).toMatchObject({ ok: false, reason: expect.stringContaining("only PDF") });
  });
  it("derives tidy titles and detects the PDF header", () => {
    expect(titleFromFilename("Unit_4  —  Entropy.PDF")).toBe("Unit 4 — Entropy");
    expect(titleFromFilename(".pdf")).toBe("Untitled PDF");
    expect(hasPdfHeader(new TextEncoder().encode("%PDF-1.7\n..."))).toBe(true);
    expect(hasPdfHeader(new TextEncoder().encode("PK\u0003\u0004 zip"))).toBe(false);
  });
});

describe("sample PDF generator", () => {
  it("produces a PDF that pdf.js parses with the right page count", async () => {
    const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
    const warnings: string[] = [];
    const task = pdfjs.getDocument({ data: makeSamplePdf({ title: "Thermo — Unit 1", pages: 4 }), useSystemFonts: true, verbosity: 1 });
    const warn = console.log; // pdf.js reports recovery ("Indexing all PDF objects") via console
    console.log = (...a: unknown[]) => void warnings.push(a.join(" "));
    const doc = await task.promise;
    console.log = warn;
    expect(doc.numPages).toBe(4);
    expect(warnings.filter((w) => /Indexing|Bad|Invalid/i.test(w))).toEqual([]); // a clean xref, no recovery
    const text = await (await doc.getPage(2)).getTextContent();
    expect(text.items.map((i) => ("str" in i ? i.str : "")).join(" ")).toContain("Page 2 of 4");
    await task.destroy();
  });
});

describe("materials repository: layout + thumbnails", () => {
  let repos: Repositories;
  let n = 0;
  beforeEach(() => {
    repos = createRepositories(new CadenceDB(`materials-test-${++n}`));
  });
  async function subject() {
    const user = await repos.users.save({ name: "S", field: "engineering", discipline: null, year: 1, semester: 1, accent: "iris", theme: "dark", reducedMotion: false });
    const sem = await repos.semesters.create({ userId: user.id, label: "S", startDate: "2026-11-01", endDate: "2027-03-01", weekRotation: "none", firstWeekType: "A", holidays: [] });
    return repos.subjects.create({ semesterId: sem.id, name: "Thermo", color: "subject-1", glyph: "flask" });
  }
  const make = (subjectId: string, title: string, groupId?: string) =>
    repos.materials.create({ subjectId, groupId, title, kind: "pdf", pageCount: 3, sizeBytes: 9 }, new Blob([title]));

  it("applies a board layout atomically (groups + order), leaving unchanged rows untouched", async () => {
    const sub = await subject();
    const u1 = await repos.materialGroups.create({ subjectId: sub.id, name: "Unit 1" });
    const u2 = await repos.materialGroups.create({ subjectId: sub.id, name: "Unit 2" });
    const a = await make(sub.id, "a", u1.id);
    const b = await make(sub.id, "b", u1.id);
    const c = await make(sub.id, "c");
    const before = (await repos.materials.get(a.id))!.updatedAt;
    await new Promise((r) => setTimeout(r, 5));

    await repos.materials.applyLayout([
      { groupId: undefined, ids: [] },
      { groupId: u1.id, ids: [a.id] },
      { groupId: u2.id, ids: [c.id, b.id] },
    ]);
    expect((await repos.materials.listByGroup(sub.id, u1.id)).map((m) => m.title)).toEqual(["a"]);
    expect((await repos.materials.listByGroup(sub.id, u2.id)).map((m) => m.title)).toEqual(["c", "b"]);
    expect((await repos.materials.listByGroup(sub.id, undefined)).map((m) => m.title)).toEqual([]);
    expect((await repos.materials.get(a.id))!.updatedAt).toBe(before); // a didn't move
    // ids that no longer exist are skipped, not fatal
    await expect(repos.materials.applyLayout([{ groupId: u1.id, ids: ["ghost", a.id] }])).resolves.toBeUndefined();
  });

  it("stores page-1 thumbnails beside the PDF and removes both with the material", async () => {
    const sub = await subject();
    const m = await make(sub.id, "unit1");
    await repos.materials.setThumbnail(m.id, new Blob(["jpeg-bytes"], { type: "image/jpeg" }));
    expect(await (await repos.materials.getThumbnail(m.id))?.text()).toBe("jpeg-bytes");
    expect(await (await repos.materials.getBlob(m.id))?.text()).toBe("unit1");
    expect(await repos.materials.getThumbnail("missing")).toBeUndefined();
    await repos.materials.remove(m.id);
    expect(await repos.materials.getThumbnail(m.id)).toBeUndefined();
    expect(await repos.materials.getBlob(m.id)).toBeUndefined();
  });
});
