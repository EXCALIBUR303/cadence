import { expandOccurrences } from "@/lib/schedule/recurrence";
import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import { CadenceDB } from "@/lib/db/schema";
import { createRepositories, type Repositories } from "@/lib/repositories/create";
import { withAlias } from "@/lib/schedule/trace";

let repos: Repositories;
let n = 0;
beforeEach(() => {
  repos = createRepositories(new CadenceDB(`cadence-sched-${++n}`));
});

async function base() {
  const user = await repos.users.save({ name: "Sid", field: "engineering", discipline: "cse", year: 2, semester: 3, accent: "iris", theme: "dark", reducedMotion: false });
  const sem = await repos.semesters.create({ userId: user.id, label: "Sem 3", startDate: "2026-11-02", endDate: "2026-12-18", weekRotation: "none", firstWeekType: "A", holidays: [] });
  const [a] = await repos.subjects.bulkCreate(sem.id, [{ name: "Data Structures", color: "subject-1", glyph: "code" }]);
  return { sem, a };
}

describe("schedule repositories", () => {
  it("createMany writes all slots, or none when one is invalid", async () => {
    const { sem, a } = await base();
    const mk = (day: number, start: string, end: string) => ({ semesterId: sem.id, subjectId: a.id, dayOfWeek: day, start, end, kind: "lecture" as const, weekFilter: "all" as const });
    const rows = await repos.slots.createMany([mk(1, "09:00", "10:00"), mk(3, "09:00", "10:00"), mk(5, "09:00", "10:00")]);
    expect(rows).toHaveLength(3);
    await expect(repos.slots.createMany([mk(2, "09:00", "10:00"), mk(2, "11:00", "10:00")])).rejects.toThrow(/end after/);
    expect(await repos.slots.listBySemester(sem.id)).toHaveLength(3);
  });

  it("skipping a class and undoing it: the occurrence shows as cancelled with its exception, then returns", async () => {
    const { sem, a } = await base();
    const slot = await repos.slots.create({ semesterId: sem.id, subjectId: a.id, dayOfWeek: 1, start: "09:00", end: "10:00", kind: "lecture", weekFilter: "all" });
    const semester = (await repos.semesters.get(sem.id))!;
    const window = { slots: [slot], semester, from: new Date(2026, 10, 16).getTime(), to: new Date(2026, 10, 17).getTime(), includeCancelled: true };
    const status = async () => expandOccurrences({ ...window, exceptions: await repos.slotExceptions.listForSlots([slot.id]) });

    expect((await status()).map((o) => o.status)).toEqual(["scheduled"]);
    const ex = await repos.slotExceptions.cancel(slot.id, "2026-11-16");
    const skipped = await status();
    expect(skipped).toHaveLength(1);
    expect(skipped[0]).toMatchObject({ status: "cancelled", slotId: slot.id, date: "2026-11-16", exceptionId: ex.id });
    // skipping twice is idempotent
    await repos.slotExceptions.cancel(slot.id, "2026-11-16");
    expect(await repos.slotExceptions.listForSlots([slot.id])).toHaveLength(1);

    await repos.slotExceptions.remove((await status())[0].exceptionId!);
    expect((await status()).map((o) => o.status)).toEqual(["scheduled"]);
  });

  it("completing a deadline, undoing it and completing it again leaves the right data", async () => {
    const { a } = await base();
    const d = await repos.deadlines.create({ subjectId: a.id, title: "HW3", kind: "assignment", dueAt: 5000 });
    expect((await repos.deadlines.listPending()).map((x) => x.id)).toEqual([d.id]);

    await repos.deadlines.setDone(d.id, true);
    expect(await repos.deadlines.listPending()).toEqual([]);
    expect((await repos.deadlines.get(d.id))?.doneAt).toBeTypeOf("number");

    await repos.deadlines.setDone(d.id, false);
    expect((await repos.deadlines.listPending()).map((x) => x.id)).toEqual([d.id]);
    expect((await repos.deadlines.get(d.id))?.doneAt).toBeUndefined();

    await repos.deadlines.setDone(d.id, true);
    expect(await repos.deadlines.listPending()).toEqual([]);
  });

  it("remembers a subject's aliases", async () => {
    const { a } = await base();
    await repos.subjects.update(a.id, { aliases: withAlias(a, "dsa") });
    const again = await repos.subjects.get(a.id);
    expect(again?.aliases).toEqual(["dsa"]);
  });

  it("lists done and pending deadlines together, soonest first", async () => {
    const { a } = await base();
    const d1 = await repos.deadlines.create({ subjectId: a.id, title: "later", kind: "assignment", dueAt: 2000 });
    await repos.deadlines.create({ subjectId: a.id, title: "sooner", kind: "assignment", dueAt: 1000 });
    await repos.deadlines.setDone(d1.id, true);
    expect((await repos.deadlines.listAll()).map((d) => d.title)).toEqual(["sooner", "later"]);
    expect(await repos.deadlines.listPending()).toHaveLength(1);
  });

  it("keeps the trace photo per semester and removes it with the semester", async () => {
    const { sem } = await base();
    await repos.semesters.setTracePhoto(sem.id, new Blob(["img"], { type: "image/jpeg" }));
    expect((await repos.semesters.getTracePhoto(sem.id))?.size).toBe(3);
    await repos.semesters.clearTracePhoto(sem.id);
    expect(await repos.semesters.getTracePhoto(sem.id)).toBeUndefined();
    await repos.semesters.setTracePhoto(sem.id, new Blob(["x"]));
    await repos.semesters.remove(sem.id);
    expect(await repos.semesters.getTracePhoto(sem.id)).toBeUndefined();
  });

  it("removing an exam or deadline drops its reminder settings too", async () => {
    const { a } = await base();
    const e = await repos.exams.create({ subjectId: a.id, title: "Midsem", kind: "midterm", startsAt: 1_000_000 });
    await repos.reminders.setOffsets("exam", e.id, [60]);
    await repos.exams.remove(e.id);
    expect(await repos.reminders.forSource("exam", e.id)).toBeUndefined();
  });
});
