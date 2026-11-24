import "fake-indexeddb/auto";
import { strToU8, zipSync } from "fflate";
import { beforeEach, describe, expect, it } from "vitest";
import { CadenceDB } from "@/lib/db/schema";
import { makeSamplePdf } from "@/lib/dev/sample-pdf";
import { BackupError, backupFilename, packBackup, readBackup, readManifest } from "@/lib/backup/format";
import { createRepositories, type Repositories } from "@/lib/repositories/create";

let repos: Repositories;
let n = 0;
beforeEach(() => {
  repos = createRepositories(new CadenceDB(`cadence-backup-${++n}`));
});

async function seed(r: Repositories) {
  const user = await r.users.save({ name: "Sid", field: "engineering", discipline: "cse", year: 2, semester: 3, accent: "iris", theme: "dark", reducedMotion: false });
  const sem = await r.semesters.create({ userId: user.id, label: "Sem 3", startDate: "2026-08-01", endDate: "2026-12-15", weekRotation: "none", firstWeekType: "A", holidays: ["2026-11-09"] });
  const [a] = await r.subjects.bulkCreate(sem.id, [{ name: "Thermodynamics", color: "subject-1", glyph: "flask" }]);
  const g = await r.materialGroups.create({ subjectId: a.id, name: "Unit 4" });
  const pdf = new Blob([makeSamplePdf({ title: "Unit 4", pages: 3 }) as BlobPart], { type: "application/pdf" });
  const m = await r.materials.create({ subjectId: a.id, groupId: g.id, title: "Unit 4", kind: "pdf", pageCount: 3, sizeBytes: pdf.size }, pdf);
  await r.materials.setThumbnail(m.id, new Blob(["jpeg"], { type: "image/jpeg" }));
  await r.notes.save({ subjectId: a.id, materialId: m.id, doc: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Entropy ↗" }] }] } });
  await r.highlights.create({ materialId: m.id, page: 1, rects: [{ x: 1, y: 2, w: 3, h: 4 }], color: "hl-yellow", text: "Unit 4" });
  await r.exams.create({ subjectId: a.id, title: "Midsem", kind: "midterm", startsAt: 1_800_000_000_000 });
  await r.deadlines.create({ subjectId: a.id, title: "HW", kind: "assignment", dueAt: 1_800_000_000_000 });
  await r.slots.create({ semesterId: sem.id, subjectId: a.id, dayOfWeek: 1, start: "09:00", end: "10:00", kind: "lecture", weekFilter: "all" });
  return { m, pdf };
}

describe("backup round trip", () => {
  it("exports everything and restores it into an empty database, byte for byte", async () => {
    const { m, pdf } = await seed(repos);
    const exported = await repos.backup.export();
    const zip = await packBackup({ ...exported, now: 42 });

    const manifest = await readManifest(zip);
    expect(manifest).toMatchObject({ app: "cadence", version: 3, schema: 3, exportedAt: 42 });
    expect(manifest.counts.subjects).toBe(1);
    expect(manifest.blobs.map((b) => b.id).sort()).toEqual([m.id, `thumb:${m.id}`].sort());

    const fresh = createRepositories(new CadenceDB(`cadence-backup-restore-${n}`));
    const { payload } = await readBackup(zip, fresh.backup.tableNames());
    await fresh.backup.restore(payload);

    const counts = await fresh.backup.counts();
    expect(counts).toMatchObject({ subjects: 1, materials: 1, notes: 1, exams: 1, deadlines: 1, slots: 1 });
    const restored = await fresh.materials.getBlob(m.id);
    expect(restored?.size).toBe(pdf.size);
    expect(new Uint8Array(await restored!.arrayBuffer())).toEqual(new Uint8Array(await pdf.arrayBuffer()));
    expect((await fresh.materials.getThumbnail(m.id))?.type).toBe("image/jpeg");
    expect((await fresh.highlights.listByMaterial(m.id))[0].text).toBe("Unit 4");
    expect((await fresh.notes.forMaterial(m.id))?.doc).toEqual((await repos.notes.forMaterial(m.id))?.doc);
    const user = await fresh.users.current();
    expect((await fresh.semesters.current(user!.id))?.holidays).toEqual(["2026-11-09"]);
  });

  it("restore replaces what is there, including data the backup doesn't have", async () => {
    await seed(repos);
    const zip = await packBackup({ ...(await repos.backup.export()) });
    // add something after the backup, then restore
    const sem = await repos.semesters.current((await repos.users.current())!.id);
    await repos.subjects.create({ semesterId: sem!.id, name: "Added later", color: "subject-2", glyph: "book" });
    expect((await repos.backup.counts()).subjects).toBe(2);
    const { payload } = await readBackup(zip, repos.backup.tableNames());
    await repos.backup.restore(payload);
    expect((await repos.backup.counts()).subjects).toBe(1);
  });

  it("a failed restore changes nothing (one transaction)", async () => {
    await seed(repos);
    const before = await repos.backup.counts();
    // duplicate ids make bulkAdd throw halfway through
    const bad = { tables: { subjects: [{ id: "x" }, { id: "x" }] }, blobs: [] };
    await expect(repos.backup.restore(bad)).rejects.toThrow();
    expect(await repos.backup.counts()).toEqual(before);
  });

  it("names the file by date", () => {
    expect(backupFilename(new Date(2026, 10, 7))).toBe("cadence-backup-2026-11-07.zip");
  });
});

describe("backup validation", () => {
  const tables = ["subjects", "materials"];
  const zipOf = (files: Record<string, string | Uint8Array>) =>
    new Blob([zipSync(Object.fromEntries(Object.entries(files).map(([k, v]) => [k, typeof v === "string" ? strToU8(v) : v]))) as BlobPart]);
  const manifest = (extra: object = {}) => JSON.stringify({ app: "cadence", version: 1, schema: 1, exportedAt: 1, counts: {}, blobs: [], ...extra });

  it("rejects things that aren't backups, with a reason", async () => {
    await expect(readBackup(new Blob(["not a zip"]), tables)).rejects.toThrow(/readable/);
    await expect(readBackup(zipOf({ "hello.txt": "hi" }), tables)).rejects.toThrow(/no manifest/);
    await expect(readBackup(zipOf({ "manifest.json": JSON.stringify({ app: "other", version: 1, counts: {}, blobs: [] }), "data.json": "{}" }), tables)).rejects.toThrow(/isn’t a Cadence backup/);
    await expect(readBackup(zipOf({ "manifest.json": manifest({ version: 99 }), "data.json": "{}" }), tables)).rejects.toThrow(/newer version/);
    await expect(readBackup(zipOf({ "manifest.json": manifest() }), tables)).rejects.toThrow(/missing its data/);
    await expect(readBackup(zipOf({ "manifest.json": "{oops", "data.json": "{}" }), tables)).rejects.toThrow(/damaged/);
    await expect(readManifest(new Blob(["x"]))).rejects.toBeInstanceOf(BackupError);
  });
  it("rejects damaged tables, missing or wrong-sized files, and PDFs without their file", async () => {
    await expect(readBackup(zipOf({ "manifest.json": manifest(), "data.json": JSON.stringify({ subjects: "no" }) }), tables)).rejects.toThrow(/damaged/);
    await expect(readBackup(zipOf({ "manifest.json": manifest(), "data.json": JSON.stringify({ subjects: [{ name: "no id" }] }) }), tables)).rejects.toThrow(/without an id/);
    const b = { id: "m1", type: "application/pdf", size: 4, file: "files/0" };
    await expect(readBackup(zipOf({ "manifest.json": manifest({ blobs: [b] }), "data.json": "{}" }), tables)).rejects.toThrow(/missing one of its files/);
    await expect(readBackup(zipOf({ "manifest.json": manifest({ blobs: [b] }), "data.json": "{}", "files/0": new Uint8Array(3) }), tables)).rejects.toThrow(/wrong size/);
    const mat = JSON.stringify({ materials: [{ id: "m1", kind: "pdf", blobRef: "m1" }] });
    await expect(readBackup(zipOf({ "manifest.json": manifest(), "data.json": mat }), tables)).rejects.toThrow(/PDF is listed/);
  });
  it("accepts an older backup that lacks some tables", async () => {
    const { payload } = await readBackup(zipOf({ "manifest.json": manifest(), "data.json": JSON.stringify({ subjects: [{ id: "a" }] }) }), tables);
    expect(Object.keys(payload.tables)).toEqual(["subjects"]);
  });
});

import { backupHealth, describeBackupAge, formatBytes } from "@/lib/backup/storage";
describe("storage helpers", () => {
  it("formats sizes", () => {
    expect(formatBytes(0)).toBe("0 B");
    expect(formatBytes(1536)).toBe("1.5 KB");
    expect(formatBytes(48 * 1024 * 1024)).toBe("48 MB");
    expect(formatBytes(12.4 * 1024 ** 3)).toBe("12.4 GB");
    expect(formatBytes(NaN)).toBe("—");
  });
  it("judges backup health only when there is something to lose", () => {
    const now = 100 * 86_400_000;
    expect(backupHealth(null, now, false)).toBe("fresh");
    expect(backupHealth(null, now, true)).toBe("none");
    expect(backupHealth(now - 5 * 86_400_000, now, true)).toBe("fresh");
    expect(backupHealth(now - 40 * 86_400_000, now, true)).toBe("stale");
  });
  it("describes the age in plain words", () => {
    const now = 100 * 86_400_000;
    expect(describeBackupAge(null, now)).toBe("never");
    expect(describeBackupAge(now - 1000, now)).toBe("today");
    expect(describeBackupAge(now - 86_400_000, now)).toBe("yesterday");
    expect(describeBackupAge(now - 9 * 86_400_000, now)).toBe("9 days ago");
  });
});
