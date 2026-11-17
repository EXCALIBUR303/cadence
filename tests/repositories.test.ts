import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import { CadenceDB } from "@/lib/db/schema";
import { createRepositories, type Repositories } from "@/lib/repositories/create";
import { expandOccurrences } from "@/lib/schedule/recurrence";
import { evaluateReminders, presentEvents } from "@/lib/schedule/reminders";
import { buildSeedSubjects } from "@/lib/seeds/catalog";

let repos: Repositories;
let dbCount = 0;
beforeEach(() => {
  repos = createRepositories(new CadenceDB(`cadence-test-${++dbCount}`));
});

async function setup() {
  const user = await repos.users.save({
    name: "Sid",
    field: "engineering",
    discipline: "cse",
    year: 2,
    semester: 3,
    accent: "iris",
    theme: "dark",
    reducedMotion: false,
  });
  const sem = await repos.semesters.create({
    userId: user.id,
    label: "Sem 3",
    startDate: "2026-11-02",
    endDate: "2026-12-18",
    weekRotation: "none",
    firstWeekType: "A",
    holidays: [],
  });
  return { user, sem };
}

describe("users & semesters", () => {
  it("saves a single on-device user and keeps one record on re-save", async () => {
    const { user } = await setup();
    const again = await repos.users.save({ ...user, name: "Sidharth" });
    expect(again.id).toBe(user.id);
    expect((await repos.users.current())?.name).toBe("Sidharth");
    expect(await repos.users.current()).toMatchObject({ createdAt: user.createdAt });
  });

  it("finds the latest semester and edits holidays idempotently", async () => {
    const { user, sem } = await setup();
    const older = await repos.semesters.create({ ...sem, id: undefined, label: "Sem 2", startDate: "2026-01-05", endDate: "2026-05-01" });
    expect((await repos.semesters.current(user.id))?.id).toBe(sem.id);
    expect(older.id).not.toBe(sem.id);
    await repos.semesters.addHoliday(sem.id, "2026-11-23");
    await repos.semesters.addHoliday(sem.id, "2026-11-23");
    await repos.semesters.addHoliday(sem.id, "2026-11-09");
    expect((await repos.semesters.get(sem.id))?.holidays).toEqual(["2026-11-09", "2026-11-23"]);
    await repos.semesters.removeHoliday(sem.id, "2026-11-09");
    expect((await repos.semesters.get(sem.id))?.holidays).toEqual(["2026-11-23"]);
  });
});

describe("subjects", () => {
  it("bulk-creates seeds in order, lists them sorted, and reorders", async () => {
    const { sem } = await setup();
    const seeds = buildSeedSubjects("engineering", "cse", 2);
    const created = await repos.subjects.bulkCreate(sem.id, seeds);
    expect(created.map((s) => s.order)).toEqual(seeds.map((_, i) => i));

    const listed = await repos.subjects.listBySemester(sem.id);
    expect(listed.map((s) => s.name)).toEqual(seeds.map((s) => s.name));

    const ids = listed.map((s) => s.id);
    await repos.subjects.reorder([...ids].reverse());
    expect((await repos.subjects.listBySemester(sem.id)).map((s) => s.id)).toEqual([...ids].reverse());
  });

  it("hides archived subjects unless asked", async () => {
    const { sem } = await setup();
    const a = await repos.subjects.create({ semesterId: sem.id, name: "A", color: "subject-1", glyph: "book" });
    await repos.subjects.create({ semesterId: sem.id, name: "B", color: "subject-2", glyph: "book" });
    await repos.subjects.update(a.id, { archived: true });
    expect((await repos.subjects.listBySemester(sem.id)).map((s) => s.name)).toEqual(["B"]);
    expect(await repos.subjects.listBySemester(sem.id, { includeArchived: true })).toHaveLength(2);
    expect((await repos.subjects.get(a.id))?.updatedAt).toBeGreaterThanOrEqual(a.updatedAt);
  });

  it("removing a subject cascades to everything that hangs off it", async () => {
    const { sem } = await setup();
    const [thermo, other] = await repos.subjects.bulkCreate(sem.id, [
      { name: "Thermo", color: "subject-1", glyph: "flask" },
      { name: "Other", color: "subject-2", glyph: "book" },
    ]);
    const unit = await repos.materialGroups.create({ subjectId: thermo.id, name: "Unit 1" });
    const pdf = await repos.materials.create(
      { subjectId: thermo.id, groupId: unit.id, title: "Unit 1.pdf", kind: "pdf", pageCount: 10, sizeBytes: 5 },
      new Blob(["hello"], { type: "application/pdf" }),
    );
    await repos.notes.save({ subjectId: thermo.id, materialId: pdf.id, doc: { a: 1 } });
    await repos.notes.save({ subjectId: thermo.id, doc: { free: true } });
    await repos.highlights.create({ materialId: pdf.id, page: 1, rects: [], color: "yellow", text: "x" });
    const session = await repos.studySessions.start(pdf.id);
    await repos.studySessions.end(session.id, [1, 2]);
    const slot = await repos.slots.create({
      semesterId: sem.id, subjectId: thermo.id, dayOfWeek: 1, start: "09:00", end: "10:00", kind: "lecture", weekFilter: "all",
    });
    await repos.slotExceptions.cancel(slot.id, "2026-11-23");
    await repos.reminders.setOffsets("slot", slot.id, [15]);
    const exam = await repos.exams.create({ subjectId: thermo.id, title: "Mid", kind: "midterm", startsAt: Date.now() + 1e9 });
    await repos.reminders.setOffsets("exam", exam.id, [60]);
    const dl = await repos.deadlines.create({ subjectId: thermo.id, title: "HW", kind: "assignment", dueAt: Date.now() + 1e8 });
    await repos.reminders.setOffsets("deadline", dl.id, [60]);
    // sibling data that must survive
    const keep = await repos.materials.create({ subjectId: other.id, title: "keep.pdf", kind: "pdf", pageCount: 1, sizeBytes: 1 }, new Blob(["k"]));

    await repos.subjects.remove(thermo.id);

    expect(await repos.subjects.get(thermo.id)).toBeUndefined();
    expect(await repos.materialGroups.listBySubject(thermo.id)).toEqual([]);
    expect(await repos.materials.get(pdf.id)).toBeUndefined();
    expect(await repos.materials.getBlob(pdf.id)).toBeUndefined();
    expect(await repos.notes.forMaterial(pdf.id)).toBeUndefined();
    expect(await repos.notes.forSubject(thermo.id)).toBeUndefined();
    expect(await repos.highlights.listByMaterial(pdf.id)).toEqual([]);
    expect(await repos.studySessions.listByMaterial(pdf.id)).toEqual([]);
    expect(await repos.slots.get(slot.id)).toBeUndefined();
    expect(await repos.slotExceptions.listForSlots([slot.id])).toEqual([]);
    expect(await repos.exams.get(exam.id)).toBeUndefined();
    expect(await repos.deadlines.get(dl.id)).toBeUndefined();
    expect(await repos.reminders.listAll()).toEqual([]);

    expect(await repos.subjects.get(other.id)).toBeDefined();
    expect(await repos.materials.get(keep.id)).toBeDefined();
    expect(await (await repos.materials.getBlob(keep.id))?.text()).toBe("k");
  });
});

describe("materials & groups", () => {
  it("stores the PDF blob, appends order, remembers the page and revision state", async () => {
    const { sem } = await setup();
    const sub = await repos.subjects.create({ semesterId: sem.id, name: "S", color: "subject-1", glyph: "book" });
    const a = await repos.materials.create({ subjectId: sub.id, title: "a", kind: "pdf", pageCount: 3, sizeBytes: 5 }, new Blob(["hello"]));
    const b = await repos.materials.create({ subjectId: sub.id, title: "b", kind: "link", pageCount: 0, sizeBytes: 0 });
    expect([a.order, b.order]).toEqual([0, 1]);
    expect(a).toMatchObject({ blobRef: a.id, lastPage: 1, revisionState: "none" });
    expect(b.blobRef).toBeUndefined();
    expect(await (await repos.materials.getBlob(a.id))?.text()).toBe("hello");

    await repos.materials.setLastPage(a.id, 37);
    await repos.materials.setRevision(a.id, "revised");
    expect(await repos.materials.get(a.id)).toMatchObject({ lastPage: 37, revisionState: "revised" });
  });

  it("moves a material between groups, rewrites order, and reports exam coverage", async () => {
    const { sem } = await setup();
    const sub = await repos.subjects.create({ semesterId: sem.id, name: "S", color: "subject-1", glyph: "book" });
    const u1 = await repos.materialGroups.create({ subjectId: sub.id, name: "Unit 1" });
    const u2 = await repos.materialGroups.create({ subjectId: sub.id, name: "Unit 2" });
    const mk = (title: string, groupId?: string) =>
      repos.materials.create({ subjectId: sub.id, groupId, title, kind: "pdf", pageCount: 1, sizeBytes: 1 });
    const m1 = await mk("m1", u1.id);
    const m2 = await mk("m2", u1.id);
    const m3 = await mk("m3"); // unsorted

    expect((await repos.materials.listByGroup(sub.id, undefined)).map((m) => m.title)).toEqual(["m3"]);

    await repos.materials.moveToGroup(m3.id, u2.id, [m3.id]);
    await repos.materials.moveToGroup(m1.id, u2.id, [m3.id, m1.id]);
    expect((await repos.materials.listByGroup(sub.id, u2.id)).map((m) => m.title)).toEqual(["m3", "m1"]);
    expect((await repos.materials.listByGroup(sub.id, u1.id)).map((m) => m.title)).toEqual(["m2"]);

    await repos.materials.setRevision(m3.id, "revised");
    await repos.materials.setRevision(m2.id, "in_progress");
    expect(await repos.materials.coverage([u1.id, u2.id])).toEqual({ revised: 1, total: 3 });
    expect(await repos.materials.coverage([])).toEqual({ revised: 0, total: 0 });
  });

  it("deleting a group sends its materials to Unsorted and trims exam syllabi", async () => {
    const { sem } = await setup();
    const sub = await repos.subjects.create({ semesterId: sem.id, name: "S", color: "subject-1", glyph: "book" });
    const u1 = await repos.materialGroups.create({ subjectId: sub.id, name: "Unit 1" });
    const u2 = await repos.materialGroups.create({ subjectId: sub.id, name: "Unit 2" });
    const m = await repos.materials.create({ subjectId: sub.id, groupId: u1.id, title: "m", kind: "pdf", pageCount: 1, sizeBytes: 1 });
    const exam = await repos.exams.create({ subjectId: sub.id, title: "Mid", kind: "midterm", startsAt: 1, syllabusGroupIds: [u1.id, u2.id] });

    await repos.materialGroups.remove(u1.id);

    expect((await repos.materials.get(m.id))?.groupId).toBeUndefined();
    expect((await repos.exams.get(exam.id))?.syllabusGroupIds).toEqual([u2.id]);
    expect((await repos.materialGroups.listBySubject(sub.id)).map((g) => g.id)).toEqual([u2.id]);
  });
});

describe("notes & study sessions", () => {
  it("upserts one note per material and one free note per subject", async () => {
    const { sem } = await setup();
    const sub = await repos.subjects.create({ semesterId: sem.id, name: "S", color: "subject-1", glyph: "book" });
    const m = await repos.materials.create({ subjectId: sub.id, title: "m", kind: "pdf", pageCount: 1, sizeBytes: 1 });
    const a = await repos.notes.save({ subjectId: sub.id, materialId: m.id, doc: { v: 1 } });
    const b = await repos.notes.save({ subjectId: sub.id, materialId: m.id, doc: { v: 2 } });
    const free = await repos.notes.save({ subjectId: sub.id, doc: { free: 1 } });
    expect(b.id).toBe(a.id);
    expect(free.id).not.toBe(a.id);
    expect((await repos.notes.forMaterial(m.id))?.doc).toEqual({ v: 2 });
    expect((await repos.notes.forSubject(sub.id))?.id).toBe(free.id);
  });

  it("tracks sessions, the latest one, and total time (open sessions ignored)", async () => {
    const { sem } = await setup();
    const sub = await repos.subjects.create({ semesterId: sem.id, name: "S", color: "subject-1", glyph: "book" });
    const m = await repos.materials.create({ subjectId: sub.id, title: "m", kind: "pdf", pageCount: 1, sizeBytes: 1 });
    const s1 = await repos.studySessions.start(m.id);
    await repos.studySessions.end(s1.id, [1, 2, 3], 1);
    await new Promise((r) => setTimeout(r, 5)); // distinct startedAt (real sessions are seconds apart)
    const s2 = await repos.studySessions.start(m.id); // left open
    expect((await repos.studySessions.latest())?.id).toBe(s2.id);
    const done = (await repos.studySessions.listByMaterial(m.id)).find((x) => x.id === s1.id)!;
    expect(done).toMatchObject({ pagesViewed: [1, 2, 3], focusBlocks: 1 });
    expect(await repos.studySessions.totalMs([m.id])).toBe(done.endedAt! - done.startedAt);
    expect(await repos.studySessions.totalMs([])).toBe(0);
  });
});

describe("timetable, exams, deadlines, reminders", () => {
  it("cancel / move are idempotent per slot+date; extras accumulate", async () => {
    const { sem } = await setup();
    const slot = await repos.slots.create({
      semesterId: sem.id, subjectId: "x", dayOfWeek: 1, start: "09:00", end: "10:00", kind: "lecture", weekFilter: "all",
    });
    await repos.slotExceptions.cancel(slot.id, "2026-11-23");
    await repos.slotExceptions.cancel(slot.id, "2026-11-23");
    await repos.slotExceptions.move(slot.id, "2026-11-23", "11:00", "12:00", "B2"); // replaces the cancel
    await repos.slotExceptions.addExtra(slot.id, "2026-11-21", "10:00", "12:00");
    await repos.slotExceptions.addExtra(slot.id, "2026-11-21", "14:00", "15:00");
    const all = await repos.slotExceptions.listForSlots([slot.id]);
    expect(all.filter((e) => e.date === "2026-11-23").map((e) => e.type)).toEqual(["moved"]);
    expect(all.filter((e) => e.type === "extra")).toHaveLength(2);
    expect(await repos.slotExceptions.listInRange("2026-11-22", "2026-11-30")).toHaveLength(1);
    expect(await repos.slotExceptions.listForSlots([])).toEqual([]);
  });

  it("rejects timetable slots that end before they start (no midnight-crossing slots)", async () => {
    const { sem } = await setup();
    const base = { semesterId: sem.id, subjectId: "x", dayOfWeek: 1, kind: "lecture" as const, weekFilter: "all" as const };
    await expect(repos.slots.create({ ...base, start: "23:52", end: "00:52" })).rejects.toThrow(/end after it starts/);
    await expect(repos.slots.create({ ...base, start: "09:00", end: "09:00" })).rejects.toThrow();
    const ok = await repos.slots.create({ ...base, start: "09:00", end: "10:00" });
    await expect(repos.slots.update(ok.id, { end: "08:00" })).rejects.toThrow();
    await repos.slots.update(ok.id, { end: "11:00" });
    expect((await repos.slots.get(ok.id))?.end).toBe("11:00");
  });

  it("lists upcoming exams soonest-first and drops finished/archived ones", async () => {
    const { sem } = await setup();
    const sub = await repos.subjects.create({ semesterId: sem.id, name: "S", color: "subject-1", glyph: "book" });
    const now = Date.now();
    const H = 3_600_000;
    const later = await repos.exams.create({ subjectId: sub.id, title: "later", kind: "final", startsAt: now + 48 * H });
    const soon = await repos.exams.create({ subjectId: sub.id, title: "soon", kind: "quiz", startsAt: now + 2 * H });
    const running = await repos.exams.create({ subjectId: sub.id, title: "running", kind: "midterm", startsAt: now - H, durationMin: 180 });
    await repos.exams.create({ subjectId: sub.id, title: "over", kind: "midterm", startsAt: now - 5 * H, durationMin: 60 });
    const archived = await repos.exams.create({ subjectId: sub.id, title: "arch", kind: "midterm", startsAt: now + H });
    await repos.exams.setStatus(archived.id, "archived");

    expect((await repos.exams.upcoming(now)).map((e) => e.id)).toEqual([running.id, soon.id, later.id]);
    expect((await repos.exams.listBySubject(sub.id)).map((e) => e.title)).toEqual(["over", "running", "arch", "soon", "later"]);
  });

  it("tracks pending deadlines in due order and done-state", async () => {
    const { sem } = await setup();
    const sub = await repos.subjects.create({ semesterId: sem.id, name: "S", color: "subject-1", glyph: "book" });
    const d2 = await repos.deadlines.create({ subjectId: sub.id, title: "later", kind: "project", dueAt: 2000 });
    const d1 = await repos.deadlines.create({ subjectId: sub.id, title: "first", kind: "assignment", dueAt: 1000 });
    expect((await repos.deadlines.listPending()).map((d) => d.id)).toEqual([d1.id, d2.id]);
    await repos.deadlines.setDone(d1.id, true);
    expect((await repos.deadlines.get(d1.id))?.doneAt).toBeTypeOf("number");
    expect((await repos.deadlines.listPending()).map((d) => d.id)).toEqual([d2.id]);
    await repos.deadlines.setDone(d1.id, false);
    expect((await repos.deadlines.get(d1.id))?.doneAt).toBeUndefined();
    expect(await repos.deadlines.listInRange(500, 1500)).toHaveLength(1);
  });

  it("sets offsets, snoozes a source (creating defaults when absent) and stores custom alarms", async () => {
    const r1 = await repos.reminders.setOffsets("deadline", "d1", [60, 10]);
    const r1b = await repos.reminders.setOffsets("deadline", "d1", [5]);
    expect(r1b.id).toBe(r1.id);
    expect((await repos.reminders.forSource("deadline", "d1"))?.offsetsMin).toEqual([5]);

    await repos.reminders.snoozeSource("slot", "slotX", 12345);
    expect(await repos.reminders.forSource("slot", "slotX")).toMatchObject({ offsetsMin: [10], snoozedUntil: 12345 });

    const custom = await repos.reminders.createCustom("Leave for library", 99999);
    expect(custom).toMatchObject({ sourceType: "custom", sourceId: custom.id, at: 99999, offsetsMin: [0] });
    await repos.reminders.snooze(custom.id, 5);
    expect((await repos.reminders.forSource("custom", custom.id))?.snoozedUntil).toBe(5);
  });
});

describe("end to end: repositories → recurrence → reminders", () => {
  it("a seeded slot 9 minutes away nudges once, and cancelling it silences it", async () => {
    const { sem } = await setup();
    const [signals] = await repos.subjects.bulkCreate(sem.id, [{ name: "Signals", color: "subject-3", glyph: "chart" }]);
    // Monday 16 Nov 2026, 09:00–10:00
    const slot = await repos.slots.create({
      semesterId: sem.id, subjectId: signals.id, dayOfWeek: 1, start: "09:00", end: "10:00", kind: "lecture", weekFilter: "all", room: "204",
    });
    const now = new Date(2026, 10, 16, 8, 51).getTime();
    const run = async () => {
      const [slots, exceptions, reminders] = await Promise.all([
        repos.slots.listBySemester(sem.id),
        repos.slotExceptions.listForSlots([slot.id]),
        repos.reminders.listAll(),
      ]);
      const occurrences = expandOccurrences({
        slots, exceptions, semester: (await repos.semesters.get(sem.id))!,
        from: new Date(2026, 10, 16), to: new Date(2026, 10, 18),
      });
      return evaluateReminders({ now, occurrences, exams: [], deadlines: [], reminders, subjectNames: { [signals.id]: "Signals" } });
    };

    const ev = await run();
    expect(ev.nextUp).toMatchObject({ title: "Signals", detail: "204" });
    const shown = presentEvents(ev.events, { context: "today" }).show;
    expect(shown).toHaveLength(1);
    expect(shown[0]).toMatchObject({ presentedLevel: "nudge", minutesUntil: 9 });

    await repos.slotExceptions.cancel(slot.id, "2026-11-16"); // "I'm skipping this class"
    const after = await run();
    expect(after.events).toEqual([]);
    // the expanded window (16–18 Nov) holds no other Monday class, so nothing is "next up"
    expect(after.nextUp).toBeUndefined();
  });
});
