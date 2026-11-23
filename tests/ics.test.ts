import "fake-indexeddb/auto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import { CadenceDB } from "@/lib/db/schema";
import type { Subject, TimetableSlot } from "@/lib/db/types";
import { createRepositories, type Repositories } from "@/lib/repositories/create";
import { IcsError, lastDateOf, parseIcs, parseLine, readDuration, readTime, unescapeText, unfold } from "@/lib/schedule/ics";
import { guessKind, matchTitle, planImport, rowProblem, rowsFromEvents, subjectPart, type ReviewRow } from "@/lib/schedule/review";

/** Stage 10: calendar files (PLAN_V2 §3.7). Three fixtures, the review rows they make, and the all-or-none write. */

const fixture = (name: string) => readFileSync(join(__dirname, "fixtures/ics", name), "utf8");

const subject = (id: string, name: string, extra: Partial<Subject> = {}): Subject => ({
  id,
  semesterId: "sem",
  name,
  color: "subject-1",
  glyph: "book",
  order: Number(id.replace(/\D/g, "")) || 0,
  archived: false,
  createdAt: 0,
  updatedAt: 0,
  ...extra,
});

const SUBJECTS: Subject[] = [
  subject("s1", "Thermodynamics"),
  subject("s2", "Data Structures", { aliases: ["dsa"] }),
  subject("s3", "Signals & Systems", { code: "EC201" }),
  subject("s4", "Engineering Maths"),
  subject("s5", "Digital Logic"),
  subject("s6", "Object-Oriented Programming"),
  subject("s7", "Databases"),
];

const SEMESTER = { startDate: "2025-01-06", endDate: "2025-04-30", weekRotation: "none" as const, firstWeekType: "A" as const };

let n = 0;
const makeId = () => `id${++n}`;

/** The rows as plain facts: what the tests compare. */
const facts = (rows: ReviewRow[]) =>
  rows.map((r) => ({
    type: r.type,
    day: r.dayOfWeek,
    ...(r.date ? { date: r.date } : {}),
    start: r.start,
    end: r.end,
    subject: r.subject,
    kind: r.kind,
    room: r.room,
    weekFilter: r.weekFilter,
    include: r.include,
  }));

describe("reading the file", () => {
  it("unfolds continuation lines (CRLF or LF) and keeps quoted colons in parameters", () => {
    expect(unfold("SUMMARY:Data Str\r\n uctures\r\nX:1\n\tand more")).toEqual(["SUMMARY:Data Structures", "X:1and more"]);
    expect(parseLine('DTSTART;TZID="India Standard Time":20250110T140000')).toEqual({ name: "DTSTART", params: { TZID: "India Standard Time" }, value: "20250110T140000" });
    expect(parseLine('X;P="a:b":c')?.value).toBe("c");
    expect(unescapeText("LT-1\\, Block\\; 2\\nnext\\\\")).toBe("LT-1, Block; 2\nnext\\");
  });

  it("reads TZID / floating times as written and UTC times in the calendar's zone", () => {
    expect(readTime("20250106T090000", "Asia/Kolkata")).toEqual({ date: "2025-01-06", time: "09:00", allDay: false });
    expect(readTime("20250118T083000Z", "Asia/Kolkata")).toEqual({ date: "2025-01-18", time: "14:00", allDay: false });
    expect(readTime("20250118T233000Z", "Asia/Kolkata")).toEqual({ date: "2025-01-19", time: "05:00", allDay: false });
    expect(readTime("20250126", "UTC")).toEqual({ date: "2025-01-26", time: "00:00", allDay: true });
    expect(readTime("garbage", "UTC")).toBeNull();
    expect(readDuration("PT1H30M")).toBe(90);
    expect(readDuration("P1D")).toBe(1440);
    expect(readDuration("P")).toBeNull();
  });

  it("finds where a COUNT series ends, counting the first date", () => {
    const e = { start: { date: "2025-01-07", time: "11:00" }, rrule: { freq: "WEEKLY", byDay: [2, 4], interval: 1, count: 12 } };
    expect(lastDateOf(e)).toBe("2025-02-13");
    expect(lastDateOf({ ...e, rrule: { ...e.rrule, count: 3, interval: 2 } })).toBe("2025-01-21");
    expect(lastDateOf({ ...e, rrule: { ...e.rrule, count: undefined } })).toBeUndefined();
  });

  it("refuses something that isn't a calendar", () => {
    expect(() => parseIcs("hello")).toThrow(IcsError);
  });
});

describe("titles", () => {
  it("guesses the kind and takes it off the subject part", () => {
    expect(guessKind("Data Structures Lab")).toBe("lab");
    expect(guessKind("Maths - Tutorial")).toBe("tutorial");
    expect(guessKind("DSA-L")).toBe("lab");
    expect(guessKind("Reading group seminar")).toBe("other");
    expect(guessKind("Databases")).toBe("lecture");
    expect(subjectPart("Thermo - Lab")).toBe("Thermo");
    expect(subjectPart("Object-Oriented Programming (Lecture)")).toBe("Object-Oriented Programming");
  });

  it("matches through aliases, codes, names and initials", () => {
    expect(matchTitle("DSA Lecture", SUBJECTS)).toEqual({ subjectId: "s2", confidence: "high" }); // the alias
    expect(matchTitle("DSA extra class", SUBJECTS)?.subjectId).toBe("s2");
    expect(matchTitle("EC201 Signals & Systems (Tutorial)", SUBJECTS)?.subjectId).toBe("s3"); // the code
    expect(matchTitle("DL lab", SUBJECTS)).toEqual({ subjectId: "s5", confidence: "medium" }); // initials
    expect(matchTitle("Dentist", SUBJECTS)).toBeUndefined();
  });
});

describe("the three fixtures make the expected rows", () => {
  it("Google: TZID, a VALARM, RECURRENCE-ID changes, a UTC one-off, an all-day holiday", () => {
    const cal = parseIcs(fixture("google.ics"));
    expect(cal.name).toBe("Sem 4 timetable");
    expect(cal.zone).toBe("Asia/Kolkata");
    const { rows, summary } = rowsFromEvents(cal.events, { semester: SEMESTER, subjects: SUBJECTS, slots: [], makeId });
    expect(facts(rows)).toEqual([
      { type: "weekly", day: 1, start: "09:00", end: "10:00", subject: "s2", kind: "lecture", room: "LT-1, Academic Block", weekFilter: "all", include: true },
      { type: "weekly", day: 1, start: "10:00", end: "11:00", subject: "", kind: "lecture", room: undefined, weekFilter: "all", include: false },
      { type: "weekly", day: 2, start: "11:00", end: "12:00", subject: "s3", kind: "tutorial", room: "Room 104", weekFilter: "all", include: true },
      { type: "weekly", day: 3, start: "09:00", end: "10:00", subject: "s2", kind: "lecture", room: "LT-1, Academic Block", weekFilter: "all", include: true },
      { type: "weekly", day: 4, start: "14:00", end: "16:00", subject: "s2", kind: "lab", room: "CS Lab 2", weekFilter: "all", include: true },
      { type: "weekly", day: 5, start: "09:00", end: "10:00", subject: "s2", kind: "lecture", room: "LT-1, Academic Block", weekFilter: "all", include: true },
      { type: "extra", day: 6, date: "2025-01-18", start: "14:00", end: "15:00", subject: "s2", kind: "lecture", room: "LT-1", weekFilter: "all", include: true },
    ]);
    // the Monday lecture of 13 Jan moved to 11:00; the Wednesday of 15 Jan was cancelled
    expect(rows[0].moves).toEqual([{ date: "2025-01-13", start: "11:00", end: "12:00" }]);
    expect(rows[3].cancels).toEqual(["2025-01-15"]);
    expect(rows[1].notes[0]).toMatch(/before this semester/);
    expect(rows[4].notes).toContain("The calendar ends it on 24 Apr 2025");
    expect(summary).toEqual({ weekly: 6, extra: 1, leftOut: 2 }); // Republic Day, Dentist
  });

  it("Outlook: floating times, a quoted Windows TZID, EXDATE, COUNT, every other week, a cancelled and a monthly event", () => {
    const cal = parseIcs(fixture("outlook.ics"));
    const ab = { ...SEMESTER, weekRotation: "AB" as const };
    const { rows, summary } = rowsFromEvents(cal.events, { semester: ab, subjects: SUBJECTS, slots: [], makeId });
    expect(facts(rows)).toEqual([
      { type: "weekly", day: 1, start: "15:00", end: "16:00", subject: "s6", kind: "lecture", room: "Main Hall, ground floor, enter from the east side by the library steps", weekFilter: "all", include: true },
      { type: "weekly", day: 2, start: "11:00", end: "12:00", subject: "s4", kind: "lecture", room: "Room B204, Block 2", weekFilter: "all", include: true },
      { type: "weekly", day: 4, start: "11:00", end: "12:00", subject: "s4", kind: "lecture", room: "Room B204, Block 2", weekFilter: "all", include: true },
      { type: "weekly", day: 5, start: "14:00", end: "17:00", subject: "s1", kind: "lab", room: "Heat Lab", weekFilter: "A", include: true },
    ]);
    expect(rows[1].cancels).toEqual(["2025-01-21", "2025-01-28"]);
    expect(rows[2].cancels).toEqual([]);
    expect(rows[1].notes).toContain("The calendar ends it on 11 Feb 2025"); // its last Tuesday
    expect(rows[2].notes).toContain("The calendar ends it on 13 Feb 2025");
    expect(rows[3].matched).toEqual({ subjectId: "s1", confidence: "medium" });
    expect(summary.leftOut).toBe(2);

    // without A/B weeks, every other week is added as every week, with a note
    const plain = rowsFromEvents(cal.events, { semester: SEMESTER, subjects: SUBJECTS, slots: [], makeId }).rows;
    expect(plain[3].weekFilter).toBe("all");
    expect(plain[3].notes[0]).toMatch(/Every other week/);
  });

  it("hand-written minimal: LF only, DURATION, no BYDAY, an unknown subject", () => {
    const cal = parseIcs(fixture("minimal.ics"), { zone: "UTC" });
    const { rows } = rowsFromEvents(cal.events, { semester: SEMESTER, subjects: SUBJECTS, slots: [], makeId });
    expect(facts(rows)).toEqual([
      { type: "weekly", day: 3, start: "10:00", end: "11:30", subject: "s7", kind: "lecture", room: undefined, weekFilter: "all", include: true },
      { type: "weekly", day: 4, start: "16:00", end: "18:00", subject: "s5", kind: "lab", room: undefined, weekFilter: "all", include: true },
      { type: "weekly", day: 5, start: "09:00", end: "10:00", subject: "", kind: "other", room: undefined, weekFilter: "all", include: true },
    ]);
    expect(rowProblem(rows[2], rows, [])).toBe("Choose its subject");
    expect(rowProblem(rows[0], rows, [])).toBeNull();
  });

  it("a class already in the week is proposed but not ticked", () => {
    const cal = parseIcs(fixture("minimal.ics"), { zone: "UTC" });
    const existing: TimetableSlot[] = [{ id: "x", semesterId: "sem", subjectId: "s7", dayOfWeek: 3, start: "10:00", end: "11:30", kind: "lecture", weekFilter: "all" }];
    const { rows } = rowsFromEvents(cal.events, { semester: SEMESTER, subjects: SUBJECTS, slots: existing, makeId });
    expect(rows[0].include).toBe(false);
    expect(rows[0].notes[0]).toBe("Already in your week");
  });
});

describe("the plan", () => {
  const google = () => rowsFromEvents(parseIcs(fixture("google.ics")).events, { semester: SEMESTER, subjects: SUBJECTS, slots: [], makeId }).rows;
  const ctx = { semesterId: "sem", subjects: SUBJECTS, slots: [] as TimetableSlot[], makeId, colorAt: () => "subject-9" as const, now: 1 };

  it("writes a slot per ticked weekly row (with its id), its changed dates, and extras on a class of their subject", () => {
    const rows = google();
    const plan = planImport(rows, ctx);
    expect(plan.slots.map((s) => s.id)).toEqual(rows.filter((r) => r.include && r.type === "weekly").map((r) => r.id));
    expect(plan.exceptions.map((e) => [e.type, e.date])).toEqual([
      ["moved", "2025-01-13"],
      ["cancelled", "2025-01-15"],
      ["extra", "2025-01-18"],
    ]);
    // the Saturday extra hangs on a DSA lecture (no DSA class on Saturdays)
    const extra = plan.exceptions.find((e) => e.type === "extra")!;
    expect(plan.slots.find((s) => s.id === extra.slotId)?.subjectId).toBe("s2");
    expect(plan.subjects).toEqual([]);
    expect(plan.aliases).toEqual([]);
  });

  it("an extra class with no weekly class of its subject can't be added", () => {
    const rows = google().map((r) => (r.type === "weekly" && r.subject === "s2" ? { ...r, include: false } : r));
    const extra = rows.find((r) => r.type === "extra")!;
    expect(rowProblem(extra, rows, [])).toMatch(/needs a weekly class/);
    expect(() => planImport(rows, ctx)).toThrow();
  });

  it("new subjects are made once per name; picking a subject teaches it the title's short name", () => {
    const rows = rowsFromEvents(parseIcs(fixture("minimal.ics"), { zone: "UTC" }).events, { semester: SEMESTER, subjects: SUBJECTS, slots: [], makeId }).rows;
    rows[2].subject = "new:Reading group";
    rows[1].subject = "s6"; // the matcher said Digital Logic; the student knows better
    const plan = planImport(rows, ctx);
    expect(plan.subjects.map((s) => [s.name, s.order, s.color])).toEqual([["Reading group", 8, "subject-9"]]);
    expect(plan.slots[2].subjectId).toBe(plan.subjects[0].id);
    expect(plan.aliases).toEqual([{ subjectId: "s6", alias: "dl" }]);
  });
});

describe("importPlan writes all or none", () => {
  let repos: Repositories;
  let k = 0;
  beforeEach(() => {
    repos = createRepositories(new CadenceDB(`cadence-ics-${++k}`));
  });

  async function seed() {
    const user = await repos.users.save({ name: "Sid", field: "engineering", discipline: "cse", year: 2, semester: 4, accent: "iris", theme: "dark", reducedMotion: false });
    const sem = await repos.semesters.create({ userId: user.id, label: "Sem 4", ...SEMESTER, holidays: [] });
    const subjects = await repos.subjects.bulkCreate(sem.id, [
      { name: "Databases", color: "subject-1", glyph: "database" },
      { name: "Digital Logic", color: "subject-2", glyph: "cpu" },
    ]);
    return { sem, subjects };
  }

  it("everything lands, and the learned alias matches next time", async () => {
    const { sem, subjects } = await seed();
    const rows = rowsFromEvents(parseIcs(fixture("minimal.ics"), { zone: "UTC" }).events, { semester: SEMESTER, subjects, slots: [], makeId: () => crypto.randomUUID() }).rows;
    rows[2].subject = subjects[0].id; // "Reading group seminar" is Databases' reading group
    const plan = planImport(rows, { semesterId: sem.id, subjects, slots: [], makeId: () => crypto.randomUUID(), colorAt: () => "subject-3", now: 1 });
    await repos.slots.importPlan(plan);
    expect(await repos.slots.listBySemester(sem.id)).toHaveLength(3);
    const after = await repos.subjects.listBySemester(sem.id);
    expect(after[0].aliases).toEqual(["readinggroup"]);
    expect(matchTitle("Reading group seminar", after)).toEqual({ subjectId: subjects[0].id, confidence: "high" });
  });

  it("one bad row (a duplicate id) and nothing is written: no subjects, slots or dates", async () => {
    const { sem, subjects } = await seed();
    const rows = rowsFromEvents(parseIcs(fixture("minimal.ics"), { zone: "UTC" }).events, { semester: SEMESTER, subjects, slots: [], makeId: () => crypto.randomUUID() }).rows;
    rows[2].subject = "new:Reading group";
    const plan = planImport(rows, { semesterId: sem.id, subjects, slots: [], makeId: () => crypto.randomUUID(), colorAt: () => "subject-3", now: 1 });
    plan.exceptions.push({ id: "e1", slotId: plan.slots[0].id, date: "2025-01-15", type: "cancelled" }, { id: "e1", slotId: plan.slots[0].id, date: "2025-01-22", type: "cancelled" });
    await expect(repos.slots.importPlan(plan)).rejects.toThrow();
    expect(await repos.slots.listBySemester(sem.id)).toHaveLength(0);
    expect(await repos.subjects.listBySemester(sem.id)).toHaveLength(2);
  });

  it("a slot that ends before it starts is refused before anything is written", async () => {
    const { sem, subjects } = await seed();
    await expect(
      repos.slots.importPlan({ subjects: [], slots: [{ id: "a", semesterId: sem.id, subjectId: subjects[0].id, dayOfWeek: 1, start: "10:00", end: "09:00", kind: "lecture", weekFilter: "all" }], exceptions: [], aliases: [] }),
    ).rejects.toThrow(/end after/);
    expect(await repos.slots.listBySemester(sem.id)).toHaveLength(0);
  });
});
