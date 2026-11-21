import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import type { SlotException, TimetableSlot } from "@/lib/db/types";
import { CadenceDB } from "@/lib/db/schema";
import { createRepositories, type Repositories } from "@/lib/repositories/create";
import { clashes, dayLanes, parseClassTime, parseExtraClass, slotForExtra, upcomingChanges } from "@/lib/schedule/changes";
import { expandOccurrences } from "@/lib/schedule/recurrence";
import { evaluateReminders, presentEvents } from "@/lib/schedule/reminders";
import { atTime } from "@/lib/schedule/time";

const slot = (p: Partial<TimetableSlot> & Pick<TimetableSlot, "id" | "subjectId" | "dayOfWeek">): TimetableSlot => ({
  semesterId: "sem",
  start: "09:00",
  end: "10:00",
  kind: "lecture",
  weekFilter: "all",
  ...p,
});
const SEM = { startDate: "2026-11-02", endDate: "2026-12-18" };

describe("parseClassTime", () => {
  it("accepts a time on the same day and trims the room", () => {
    expect(parseClassTime({ start: "14:00", end: "15:30", room: "  B2 " })).toEqual({ ok: true, value: { start: "14:00", end: "15:30", room: "B2" } });
    expect(parseClassTime({ start: "14:00", end: "15:30", room: "" })).toEqual({ ok: true, value: { start: "14:00", end: "15:30", room: undefined } });
  });
  it("rejects a missing time, and an end at or before the start (no crossing midnight)", () => {
    expect(parseClassTime({ start: "", end: "10:00", room: "" })).toMatchObject({ ok: false, field: "start" });
    expect(parseClassTime({ start: "10:00", end: "10:00", room: "" })).toMatchObject({ ok: false, field: "end" });
    expect(parseClassTime({ start: "23:00", end: "01:00", room: "" })).toMatchObject({ ok: false, field: "end" });
  });
});

describe("extra classes", () => {
  const slots = [
    slot({ id: "lab", subjectId: "ds", dayOfWeek: 2, kind: "lab" }),
    slot({ id: "lec", subjectId: "ds", dayOfWeek: 4 }),
    slot({ id: "other", subjectId: "sig", dayOfWeek: 1 }),
  ];
  it("borrow a slot of the same subject: same weekday first, then a lecture", () => {
    expect(slotForExtra(slots, "ds", "2026-11-17")?.id).toBe("lab"); // a Tuesday
    expect(slotForExtra(slots, "ds", "2026-11-20")?.id).toBe("lec"); // a Friday: the lecture
    expect(slotForExtra(slots, "nope", "2026-11-20")).toBeUndefined();
  });
  it("parse into the slot, date and time, inside the semester", () => {
    expect(parseExtraClass({ subjectId: "ds", date: "2026-11-21", start: "11:00", end: "12:00", room: "" }, slots, SEM)).toEqual({
      ok: true,
      value: { slotId: "lec", date: "2026-11-21", start: "11:00", end: "12:00", room: undefined },
    });
    expect(parseExtraClass({ subjectId: "ds", date: "2027-01-05", start: "11:00", end: "12:00", room: "" }, slots, SEM)).toMatchObject({ ok: false, field: "date" });
    expect(parseExtraClass({ subjectId: "ds", date: "2026-02-30", start: "11:00", end: "12:00", room: "" }, slots, SEM)).toMatchObject({ ok: false, field: "date" });
    expect(parseExtraClass({ subjectId: "nope", date: "2026-11-21", start: "11:00", end: "12:00", room: "" }, slots, SEM)).toMatchObject({ ok: false, field: "subject" });
    expect(parseExtraClass({ subjectId: "ds", date: "2026-11-21", start: "12:00", end: "11:00", room: "" }, slots, SEM)).toMatchObject({ ok: false, field: "end" });
  });
});

describe("upcomingChanges", () => {
  const slots = [slot({ id: "s1", subjectId: "ds", dayOfWeek: 1, room: "A1" })];
  const ex = (p: Partial<SlotException> & Pick<SlotException, "id" | "date" | "type">): SlotException => ({ slotId: "s1", ...p });
  it("lists skipped, moved and extra classes from today on, soonest first, with the old time of a move", () => {
    const rows = upcomingChanges(
      [
        ex({ id: "old", date: "2026-11-09", type: "cancelled" }),
        ex({ id: "x", date: "2026-11-24", type: "extra", newStart: "08:00", newEnd: "09:00" }),
        ex({ id: "m", date: "2026-11-23", type: "moved", newStart: "14:00", newEnd: "15:00", room: "B2" }),
        ex({ id: "c", date: "2026-11-16", type: "cancelled" }),
        ex({ id: "orphan", date: "2026-11-30", type: "cancelled", slotId: "gone" }),
      ],
      slots,
      [{ id: "ds", name: "Data Structures" }],
      "2026-11-16",
    );
    expect(rows.map((r) => r.id)).toEqual(["c", "m", "x"]);
    expect(rows[0]).toMatchObject({ type: "cancelled", start: atTime("2026-11-16", "09:00"), room: "A1", was: undefined });
    expect(rows[1]).toMatchObject({
      type: "moved",
      subject: "Data Structures",
      start: atTime("2026-11-23", "14:00"),
      was: { start: atTime("2026-11-23", "09:00"), end: atTime("2026-11-23", "10:00") },
      room: "B2",
    });
    expect(rows[2]).toMatchObject({ type: "extra", start: atTime("2026-11-24", "08:00"), room: "A1" });
  });
});

describe("reminders follow a moved class", () => {
  const s = slot({ id: "s1", subjectId: "ds", dayOfWeek: 1 });
  const semester = { ...SEM, weekRotation: "none" as const, firstWeekType: "A" as const, holidays: [] };
  const day = { from: new Date(2026, 10, 16).getTime(), to: new Date(2026, 10, 17).getTime() };
  const moved: SlotException = { id: "m", slotId: "s1", date: "2026-11-16", type: "moved", newStart: "14:00", newEnd: "15:00" };
  const occurrences = (exceptions: SlotException[]) => expandOccurrences({ slots: [s], exceptions, semester, ...day });
  const evaluate = (now: number, exceptions: SlotException[]) =>
    evaluateReminders({ now, occurrences: occurrences(exceptions), exams: [], deadlines: [], reminders: [], subjectNames: { ds: "Data Structures" } });

  it("nudge 10 minutes before the new time, and not before the old one", () => {
    expect(evaluate(atTime("2026-11-16", "08:52"), [moved]).events).toEqual([]);
    const ev = evaluate(atTime("2026-11-16", "13:52"), [moved]).events;
    expect(ev).toHaveLength(1);
    expect(ev[0]).toMatchObject({ level: "nudge", minutesUntil: 8, target: { title: "Data Structures", at: atTime("2026-11-16", "14:00") } });
  });

  it("a reminder already delivered for the old time doesn't swallow the one for the new time", () => {
    const before = evaluate(atTime("2026-11-16", "08:52"), []).events;
    expect(before).toHaveLength(1);
    const delivered = [before[0].key];
    // the class is moved after the 09:00 reminder was shown
    const after = evaluate(atTime("2026-11-16", "13:52"), [moved]).events;
    expect(presentEvents(after, { context: "today", delivered }).show).toHaveLength(1);
    expect(after[0].key).not.toBe(before[0].key);
  });

  it("the Pulse's next class is the moved one, at its new time", () => {
    const ev = evaluate(atTime("2026-11-16", "10:30"), [moved]);
    expect(ev.nextUp).toMatchObject({ at: atTime("2026-11-16", "14:00"), id: "s1@2026-11-16" });
  });
});

describe("move and extra through the repositories", () => {
  let repos: Repositories;
  let n = 0;
  beforeEach(() => {
    repos = createRepositories(new CadenceDB(`cadence-changes-${++n}`));
  });

  it("move, undo, add an extra and remove it: the expansion and the Changes list agree with the database", async () => {
    const user = await repos.users.save({ name: "Sid", field: "engineering", discipline: "cse", year: 2, semester: 3, accent: "iris", theme: "dark", reducedMotion: false });
    const sem = await repos.semesters.create({ userId: user.id, label: "Sem 3", ...SEM, weekRotation: "none", firstWeekType: "A", holidays: [] });
    const [a] = await repos.subjects.bulkCreate(sem.id, [{ name: "Data Structures", color: "subject-1", glyph: "code" }]);
    const s1 = await repos.slots.create({ semesterId: sem.id, subjectId: a.id, dayOfWeek: 1, start: "09:00", end: "10:00", kind: "lecture", weekFilter: "all" });
    const semester = (await repos.semesters.get(sem.id))!;
    const week = { from: new Date(2026, 10, 16).getTime(), to: new Date(2026, 10, 23).getTime() };
    const state = async () => {
      const exceptions = await repos.slotExceptions.listInRange("2026-11-16", SEM.endDate);
      return {
        occ: expandOccurrences({ slots: [s1], exceptions, semester, ...week }).map((o) => `${o.status} ${new Date(o.start).getDate()} ${new Date(o.start).getHours()}`),
        changes: upcomingChanges(exceptions, [s1], [a], "2026-11-16").map((r) => r.type),
      };
    };

    const mv = await repos.slotExceptions.move(s1.id, "2026-11-16", "14:00", "15:00");
    expect(await state()).toEqual({ occ: ["moved 16 14"], changes: ["moved"] });
    // moving again replaces the first move, it doesn't stack
    await repos.slotExceptions.move(s1.id, "2026-11-16", "16:00", "17:00");
    expect(await state()).toEqual({ occ: ["moved 16 16"], changes: ["moved"] });

    const [current] = await repos.slotExceptions.listInRange("2026-11-16", "2026-11-16");
    expect(current.id).not.toBe(mv.id);
    await repos.slotExceptions.remove(current.id);
    expect(await state()).toEqual({ occ: ["scheduled 16 9"], changes: [] });

    const parsed = parseExtraClass({ subjectId: a.id, date: "2026-11-19", start: "11:00", end: "12:00", room: "" }, [s1], SEM);
    if (!parsed.ok) throw new Error(parsed.error);
    const extra = await repos.slotExceptions.addExtra(parsed.value.slotId, parsed.value.date, parsed.value.start, parsed.value.end);
    expect(await state()).toEqual({ occ: ["scheduled 16 9", "extra 19 11"], changes: ["extra"] });
    // skipping the regular class leaves the extra alone
    await repos.slotExceptions.cancel(s1.id, "2026-11-19");
    expect((await state()).occ).toEqual(["scheduled 16 9", "extra 19 11"]);

    await repos.slotExceptions.remove(extra.id);
    expect((await state()).occ).toEqual(["scheduled 16 9"]);
  });
});

describe("clashes and lanes", () => {
  const c = (id: string, s: number, e: number, status?: string) => ({ id, start: s, end: e, status });
  it("a new time clashes with classes it overlaps, not ones it touches, skipped ones or itself", () => {
    const day = [c("a", 9, 10), c("b", 10, 11), c("x", 9, 11, "cancelled"), c("self", 12, 13)];
    expect(clashes(9.5, 10.5, day, "self").map((o) => o.id)).toEqual(["a", "b"]);
    expect(clashes(11, 12, day, "self")).toEqual([]);
    expect(clashes(12, 13, day, "self")).toEqual([]);
  });
  it("overlapping classes share a group's lanes; the rest keep one lane", () => {
    const lanes = dayLanes([c("a", 8, 9), c("b", 15, 16.5), c("c", 16, 17), c("d", 16.5, 18), c("e", 19, 20)]);
    expect(Object.fromEntries(lanes)).toEqual({
      a: { lane: 0, lanes: 1 },
      b: { lane: 0, lanes: 2 },
      c: { lane: 1, lanes: 2 },
      d: { lane: 0, lanes: 2 }, // reuses b's lane once b has ended
      e: { lane: 0, lanes: 1 },
    });
  });
});

describe("review fixes", () => {
  let repos: Repositories;
  let n = 0;
  beforeEach(() => {
    repos = createRepositories(new CadenceDB(`cadence-review-${++n}`));
  });
  async function setup() {
    const user = await repos.users.save({ name: "Sid", field: "engineering", discipline: "cse", year: 2, semester: 3, accent: "iris", theme: "dark", reducedMotion: false });
    const sem = await repos.semesters.create({ userId: user.id, label: "Sem 3", ...SEM, weekRotation: "none", firstWeekType: "A", holidays: [] });
    const [a] = await repos.subjects.bulkCreate(sem.id, [{ name: "Physics", color: "subject-1", glyph: "code" }]);
    const s1 = await repos.slots.create({ semesterId: sem.id, subjectId: a.id, dayOfWeek: 1, start: "10:00", end: "11:00", kind: "lecture", weekFilter: "all" });
    const semester = (await repos.semesters.get(sem.id))!;
    const expand = async () =>
      expandOccurrences({
        slots: [s1],
        exceptions: await repos.slotExceptions.listInRange("2026-11-16", "2026-11-16"),
        semester,
        from: new Date(2026, 10, 16).getTime(),
        to: new Date(2026, 10, 17).getTime(),
        includeCancelled: true,
      });
    return { s1, expand };
  }

  it("skipping a moved class, then Undo, brings back the move (not the usual time)", async () => {
    const { s1, expand } = await setup();
    await repos.slotExceptions.move(s1.id, "2026-11-16", "15:00", "16:00", "B2");
    const skip = await repos.slotExceptions.cancel(s1.id, "2026-11-16");
    // the skipped class is greyed out where it was going to be: at its moved time
    expect((await expand()).map((o) => [o.status, new Date(o.start).getHours(), o.room])).toEqual([["cancelled", 15, "B2"]]);
    await repos.slotExceptions.restore(skip.id);
    expect((await expand()).map((o) => [o.status, new Date(o.start).getHours(), o.room])).toEqual([["moved", 15, "B2"]]);
    // and Undo on the move itself returns the usual time
    const [moved] = await repos.slotExceptions.listInRange("2026-11-16", "2026-11-16");
    await repos.slotExceptions.restore(moved.id);
    expect((await expand()).map((o) => [o.status, new Date(o.start).getHours()])).toEqual([["scheduled", 10]]);
  });

  it("an extra class's reminder target says it is extra, so Pulse skips the extra and not the regular class", async () => {
    const { s1, expand } = await setup();
    const extra = await repos.slotExceptions.addExtra(s1.id, "2026-11-16", "15:00", "16:00");
    const ev = evaluateReminders({ now: atTime("2026-11-16", "14:52"), occurrences: await expand(), exams: [], deadlines: [], reminders: [] });
    expect(ev.events[0].target).toMatchObject({ status: "extra", exceptionId: extra.id, sourceId: s1.id });
    // what Pulse's "Skipping" does for an extra
    await repos.slotExceptions.restore(extra.id);
    expect((await expand()).map((o) => o.status)).toEqual(["scheduled"]);
  });
});
