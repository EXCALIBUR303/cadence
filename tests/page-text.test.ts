import "fake-indexeddb/auto";
import Dexie from "dexie";
import { strToU8, zipSync } from "fflate";
import { beforeEach, describe, expect, it } from "vitest";
import { packBackup, readBackup, readManifest } from "@/lib/backup/format";
import { CadenceDB } from "@/lib/db/schema";
import { makeSamplePdf } from "@/lib/dev/sample-pdf";
import { createRepositories, type Repositories } from "@/lib/repositories/create";
import { buildSearchIndex, searchEntries, searchPages } from "@/lib/search";
import { plainPageText, type TextItemLite } from "@/lib/study/pdf-search";

/** Stage 7b: the `pageText` table (schema v2), its backup, and ⌘K over it. */

let repos: Repositories;
let n = 0;
beforeEach(() => {
  repos = createRepositories(new CadenceDB(`cadence-pagetext-${++n}`));
});

async function seed(r: Repositories, pages = 3) {
  const user = await r.users.save({ name: "Sid", field: "engineering", discipline: "cse", year: 2, semester: 3, accent: "iris", theme: "dark", reducedMotion: false });
  const sem = await r.semesters.create({ userId: user.id, label: "Sem 3", startDate: "2026-08-01", endDate: "2026-12-15", weekRotation: "none", firstWeekType: "A", holidays: [] });
  const [s] = await r.subjects.bulkCreate(sem.id, [{ name: "Thermodynamics", color: "subject-1", glyph: "flask" }]);
  const pdf = new Blob([makeSamplePdf({ title: "Unit 4", pages }) as BlobPart], { type: "application/pdf" });
  const m = await r.materials.create({ subjectId: s.id, title: "Unit 4 Entropy", kind: "pdf", pageCount: pages, sizeBytes: pdf.size }, pdf);
  return { s, m, pdf };
}

describe("schema v2", () => {
  it("upgrades a v1 database in place: data kept, pageText empty, its PDFs waiting for their text", async () => {
    const name = `cadence-v1-${++n}`;
    // the v1 schema exactly as it shipped
    const v1 = new Dexie(name);
    v1.version(1).stores({
      users: "id",
      semesters: "id, userId",
      subjects: "id, semesterId, order",
      materialGroups: "id, subjectId, order",
      materials: "id, subjectId, groupId, updatedAt",
      blobs: "id",
      notes: "id, subjectId, materialId",
      highlights: "id, materialId, page",
      studySessions: "id, materialId, startedAt",
      timetableSlots: "id, semesterId, subjectId, dayOfWeek",
      slotExceptions: "id, slotId, date",
      exams: "id, subjectId, startsAt, status",
      deadlines: "id, subjectId, dueAt, done",
      reminders: "id, sourceId, [sourceType+sourceId]",
    });
    await v1.table("materials").add({ id: "m1", subjectId: "s1", title: "Old PDF", kind: "pdf", pageCount: 4, sizeBytes: 9, blobRef: "m1", order: 0, lastPage: 2, revisionState: "none", createdAt: 1, updatedAt: 1 });
    await v1.table("blobs").add({ id: "m1", data: new Blob(["%PDF-"]) });
    await v1.table("notes").add({ id: "n1", subjectId: "s1", materialId: "m1", doc: { type: "doc" }, updatedAt: 1 });
    v1.close();

    const db = new CadenceDB(name);
    await db.open();
    expect(db.verno).toBe(3);
    const r = createRepositories(db);
    expect((await r.materials.get("m1"))?.lastPage).toBe(2);
    expect(await r.notes.forMaterial("m1")).toMatchObject({ id: "n1" });
    expect(await db.pageText.count()).toBe(0);
    expect((await r.pageText.pending()).map((m) => m.id)).toEqual(["m1"]);
  });
});

describe("page text", () => {
  it("is done once every page has a row (empty ones included), and goes with its PDF", async () => {
    const { m } = await seed(repos, 3);
    expect((await repos.pageText.pending()).map((x) => x.id)).toEqual([m.id]);
    await repos.pageText.put(m.id, [
      { page: 1, text: "Entropy never decreases" },
      { page: 2, text: "" }, // a scanned page: no text, still read
    ]);
    expect((await repos.pageText.pagesFor(m.id)).sort()).toEqual([1, 2]);
    expect(await repos.pageText.pending()).toHaveLength(1);
    await repos.pageText.put(m.id, [{ page: 3, text: "Carnot" }]);
    expect(await repos.pageText.pending()).toEqual([]);

    // ⌘K only reads pages that have words
    expect((await repos.search.snapshot()).pages.map((p) => p.page).sort()).toEqual([1, 3]);

    await repos.materials.remove(m.id);
    expect(await repos.pageText.pagesFor(m.id)).toEqual([]);
    // text arriving for a PDF deleted mid-read is dropped, not left behind
    await repos.pageText.put(m.id, [{ page: 1, text: "late" }]);
    expect(await repos.pageText.pagesFor(m.id)).toEqual([]);
  });

  it("reads like the page: line ends are spaces, a hyphen at a line end joins the word", () => {
    const item = (str: string, hasEOL = false): TextItemLite => ({ str, hasEOL, top: 0 });
    expect(plainPageText([item("The increase of entro-", true), item("py over  time.", true), item("Next  line")])).toBe(
      "The increase of entropy over time. Next line",
    );
    expect(plainPageText([item("Maxwell's de"), item("mon"), item(" sorts", true), item("", true), item("x")])).toBe("Maxwell's demon sorts x");
    expect(plainPageText([])).toBe("");
  });
});

describe("backup", () => {
  it("round-trips the page text, and the manifest says format 3, schema 3", async () => {
    const { m } = await seed(repos, 2);
    await repos.pageText.put(m.id, [
      { page: 1, text: "Szilard engine" },
      { page: 2, text: "" },
    ]);
    const zip = await packBackup({ ...(await repos.backup.export()), now: 7 });
    expect(await readManifest(zip)).toMatchObject({ version: 3, schema: 3 });
    expect((await readManifest(zip)).counts.pageText).toBe(2);

    const fresh = createRepositories(new CadenceDB(`cadence-pagetext-restore-${n}`));
    const { payload } = await readBackup(zip, fresh.backup.tableNames());
    await fresh.backup.restore(payload);
    expect((await fresh.pageText.pagesFor(m.id)).sort()).toEqual([1, 2]);
    expect(await fresh.pageText.pending()).toEqual([]);
    expect((await fresh.search.snapshot()).pages[0]).toMatchObject({ materialId: m.id, page: 1, text: "Szilard engine" });
  });

  it("restores a version-1 backup (no page text): everything else lands, and its PDFs wait for their text", async () => {
    const { m, pdf } = await seed(repos, 2);
    const exported = await repos.backup.export();
    const { pageText: _dropped, ...v1Tables } = exported.tables;
    expect(_dropped).toEqual([]);
    // a backup exactly as v1 wrote it: format 1, schema 1, no pageText table
    const zip = new Blob([
      zipSync({
        "manifest.json": strToU8(
          JSON.stringify({ app: "cadence", version: 1, schema: 1, exportedAt: 1, counts: {}, blobs: [{ id: m.id, type: "application/pdf", size: pdf.size, file: "files/0" }] }),
        ),
        "data.json": strToU8(JSON.stringify(v1Tables)),
        "files/0": new Uint8Array(await pdf.arrayBuffer()),
      }) as BlobPart,
    ]);

    // something already on the device is replaced by the restore, page text included
    await repos.pageText.put(m.id, [{ page: 1, text: "stale" }]);
    const { payload } = await readBackup(zip, repos.backup.tableNames());
    await repos.backup.restore(payload);
    expect((await repos.materials.get(m.id))?.title).toBe("Unit 4 Entropy");
    expect(await repos.pageText.pagesFor(m.id)).toEqual([]);
    expect((await repos.pageText.pending()).map((x) => x.id)).toEqual([m.id]);
  });
});

describe("⌘K over PDF text", () => {
  async function index(pages: Array<{ material: "a" | "b"; page: number; text: string }>) {
    const { s, m: a } = await seed(repos, 40);
    const b = await repos.materials.create({ subjectId: s.id, title: "Lecture 9 Engines", kind: "pdf", pageCount: 40, sizeBytes: 1 }, new Blob(["x"]));
    for (const p of pages) await repos.pageText.put(p.material === "a" ? a.id : b.id, [{ page: p.page, text: p.text }]);
    return { entries: buildSearchIndex(await repos.search.snapshot()), a, b };
  }

  it("finds the words on a page, says which page, and opens it looking for the phrase", async () => {
    const { entries, a } = await index([
      { material: "a", page: 37, text: "The Szilard engine turns information into work." },
      { material: "a", page: 2, text: "Nothing to see here." },
    ]);
    const [hit, ...rest] = searchPages(entries, "szilard engine");
    expect(rest).toEqual([]);
    expect(hit.entry).toMatchObject({ kind: "page", materialId: a.id, page: 37, title: "Unit 4 Entropy", subtitle: "Thermodynamics" });
    expect(hit.find).toBe("szilard engine");
    expect(hit.snippet).toMatchObject({ match: "Szilard engine" });
  });

  it("needs every word on the page; the whole phrase ranks first; when the words are apart it looks for the longest", async () => {
    const { entries } = await index([
      { material: "a", page: 5, text: "Carnot showed the efficiency of a reversible engine depends on reservoir temperatures" },
      { material: "a", page: 9, text: "The Carnot efficiency is an upper bound" },
      { material: "b", page: 3, text: "Carnot only" },
    ]);
    const hits = searchPages(entries, "carnot efficiency");
    expect(hits.map((h) => h.entry.page)).toEqual([9, 5]);
    expect(hits.map((h) => h.find)).toEqual(["carnot efficiency", "efficiency"]);
  });

  it("matches the page's words, not the PDF's title, and keeps out of the other groups", async () => {
    const { entries } = await index([{ material: "a", page: 1, text: "Heat flows from hot to cold" }]);
    expect(searchPages(entries, "entropy")).toEqual([]); // "Entropy" is only in the title
    expect(searchEntries(entries, "heat flows")).toEqual([]); // pages are their own group
    expect(searchPages(entries, "HÉAT")).toHaveLength(1); // case and accents ignored
    expect(searchPages(entries, "he")).toEqual([]); // too short to mean anything
  });

  it("shows at most two pages of one PDF, in page order among equals, and six in all", async () => {
    const pages = [12, 3, 30, 7].map((page) => ({ material: "a" as const, page, text: "work done by the gas" }));
    const { entries, b } = await index([...pages, { material: "b", page: 1, text: "work done on the gas" }]);
    const hits = searchPages(entries, "work done");
    expect(hits.map((h) => `${h.entry.materialId === b.id ? "b" : "a"}${h.entry.page}`)).toEqual(["b1", "a3", "a7"]);
    expect(searchPages(entries, "gas", 2)).toHaveLength(2);
  });
});
