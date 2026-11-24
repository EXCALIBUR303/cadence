import "fake-indexeddb/auto";
import Dexie from "dexie";
import { strToU8, zipSync } from "fflate";
import { beforeEach, describe, expect, it } from "vitest";
import { packBackup, readBackup } from "@/lib/backup/format";
import { CadenceDB } from "@/lib/db/schema";
import { createRepositories, type Repositories } from "@/lib/repositories/create";

let repos: Repositories;
let n = 0;
beforeEach(() => {
  repos = createRepositories(new CadenceDB(`cadence-focus-${++n}`));
});

const entry = (startedAt: number, minutes: number, completed = true) => ({ startedAt, endedAt: startedAt + minutes * 60_000, minutes, completed });

describe("the focus log (schema v3)", () => {
  it("stores finished and stopped blocks, oldest first, and reads those since a time", async () => {
    await repos.focusLog.add({ ...entry(3000, 25), subjectId: "s1" });
    await repos.focusLog.add(entry(1000, 9, false));
    await repos.focusLog.add(entry(2000, 25));
    const all = await repos.focusLog.listAll();
    expect(all.map((e) => e.startedAt)).toEqual([1000, 2000, 3000]);
    expect(all[0]).toMatchObject({ minutes: 9, completed: false });
    expect(all.every((e) => typeof e.id === "string" && e.id.length > 0)).toBe(true);
    expect((await repos.focusLog.listSince(2000)).map((e) => e.startedAt).sort()).toEqual([2000, 3000]);
  });

  it("is part of the database's tables, so a backup carries it", async () => {
    expect(repos.backup.tableNames()).toContain("focusLog");
    expect(repos.backup.schemaVersion()).toBe(3);
  });

  it("round-trips through a backup file", async () => {
    await repos.focusLog.add(entry(1000, 25));
    await repos.focusLog.add(entry(5000, 10, false));
    const zip = await packBackup({ ...(await repos.backup.export()), now: 1 });
    const fresh = createRepositories(new CadenceDB(`cadence-focus-restore-${n}`));
    const { payload } = await readBackup(zip, fresh.backup.tableNames());
    await fresh.backup.restore(payload);
    const rows = await fresh.focusLog.listAll();
    expect(rows.map((r) => [r.startedAt, r.minutes, r.completed])).toEqual([[1000, 25, true], [5000, 10, false]]);
  });

  it("an older backup, made before the table existed, restores with an empty focus log", async () => {
    const files = {
      "manifest.json": strToU8(JSON.stringify({ app: "cadence", version: 2, schema: 2, exportedAt: 1, counts: { subjects: 0 }, blobs: [] })),
      "data.json": strToU8(JSON.stringify({ subjects: [] })), // no focusLog key at all
    };
    await repos.focusLog.add(entry(1000, 25)); // something is there now; restore replaces everything
    const { payload } = await readBackup(new Blob([zipSync(files) as BlobPart]), repos.backup.tableNames());
    await repos.backup.restore(payload);
    expect(await repos.focusLog.listAll()).toEqual([]);
  });
});

describe("the v2 to v3 upgrade", () => {
  it("keeps every existing row and adds the table empty", async () => {
    const name = `cadence-upgrade-${n}`;
    // a database exactly as version 2 of the app left it
    const old = new Dexie(name);
    old.version(1).stores({
      users: "id", semesters: "id, userId", subjects: "id, semesterId, order", materialGroups: "id, subjectId, order", materials: "id, subjectId, groupId, updatedAt", blobs: "id", notes: "id, subjectId, materialId", highlights: "id, materialId, page", studySessions: "id, materialId, startedAt", timetableSlots: "id, semesterId, subjectId, dayOfWeek", slotExceptions: "id, slotId, date", exams: "id, subjectId, startsAt, status", deadlines: "id, subjectId, dueAt, done", reminders: "id, sourceId, [sourceType+sourceId]",
    });
    old.version(2).stores({ pageText: "id, materialId, page" });
    await old.table("studySessions").add({ id: "ss1", materialId: "m1", startedAt: 1000, endedAt: 2000, pagesViewed: [1], focusBlocks: 1 });
    await old.table("deadlines").add({ id: "d1", title: "HW", kind: "assignment", dueAt: 5000, done: false });
    old.close();

    const upgraded = createRepositories(new CadenceDB(name));
    expect((await upgraded.studySessions.listAll()).map((s) => s.id)).toEqual(["ss1"]);
    expect((await upgraded.deadlines.listAll()).map((d) => d.id)).toEqual(["d1"]);
    expect(await upgraded.focusLog.listAll()).toEqual([]);
    await upgraded.focusLog.add(entry(1000, 25));
    expect(await upgraded.focusLog.listAll()).toHaveLength(1);
  });
});
