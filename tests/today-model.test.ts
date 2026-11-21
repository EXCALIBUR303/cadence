import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import { CadenceDB } from "@/lib/db/schema";
import { createRepositories, type Repositories } from "@/lib/repositories/create";
import { countdownParts } from "@/lib/schedule/format";
import { DAY, HOUR, MINUTE } from "@/lib/schedule/time";
import { EMPTY_EXTRAS, loadTodayExtras, type TodayExtras } from "@/lib/today/extras";
import { applyLedgerFilter, ledgerCounts, ledgerRows } from "@/lib/today/ledger";
import { buildTodayModel, deadlineLabel, lastStudiedLine, type TodayModelInput } from "@/lib/today/model";

// Monday 16 Nov 2026, 12:00
const NOW = new Date(2026, 10, 16, 12, 0).getTime();
const at = (day: number, h = 9, m = 0) => new Date(2026, 10, day, h, m).getTime();

const subjects = [
  { id: "thermo", name: "Thermodynamics", color: "subject-1" as const, glyph: "flask" },
  { id: "dsa", name: "Data Structures", color: "subject-5" as const, glyph: "network" },
  { id: "maths", name: "Maths", color: "subject-3" as const, glyph: "calculator" },
];
const base = (p: Partial<TodayModelInput> = {}): TodayModelInput => ({
  now: NOW,
  subjects,
  exams: [],
  deadlines: [],
  occurrences: [],
  hasTimetable: true,
  ...p,
});
const exam = (id: string, subjectId: string, startsAt: number) => ({ id, subjectId, title: `${id} exam`, startsAt, status: "upcoming" as const });

describe("countdownParts", () => {
  it("shows the two biggest units and steps down", () => {
    expect(countdownParts(NOW + 3 * DAY + 5 * HOUR + 20 * MINUTE, NOW)).toEqual([
      { value: 3, unit: "d", pad: 2 },
      { value: 5, unit: "h", pad: 2 },
    ]);
    expect(countdownParts(NOW + 5 * HOUR + 12 * MINUTE, NOW)).toEqual([
      { value: 5, unit: "h", pad: 2 },
      { value: 12, unit: "m", pad: 2 },
    ]);
    expect(countdownParts(NOW + 42 * MINUTE, NOW)).toEqual([{ value: 42, unit: "m", pad: 2 }]);
    expect(countdownParts(NOW + 30_000, NOW)).toEqual([]);
    expect(countdownParts(NOW - HOUR, NOW)).toEqual([]);
    expect(countdownParts(NOW + DAY, NOW)[0]).toMatchObject({ value: 1, unit: "d" });
  });
});

describe("buildTodayModel — exams", () => {
  it("sorts soonest-first, sizes by proximity, and ignores past/archived exams", () => {
    const m = buildTodayModel(
      base({
        exams: [
          exam("dsa", "dsa", at(30)),
          exam("thermo", "thermo", at(19, 17)),
          exam("maths", "maths", at(25)),
          { ...exam("old", "dsa", at(10)), status: "done" },
          exam("gone", "dsa", NOW - HOUR),
          { ...exam("arch", "dsa", at(18)), status: "archived" as const },
        ],
      }),
    );
    expect(m.exams.map((e) => e.id)).toEqual(["thermo", "maths", "dsa"]);
    expect(m.exams.map((e) => e.size)).toEqual(["large", "compact", "compact"]);
    expect(m.exams[0]).toMatchObject({ subject: "Thermodynamics", color: "var(--subject-1)", urgency: "near" });
    expect(m.exams[0].coverage).toEqual({ revised: 0, total: 0 });
    const far = buildTodayModel(base({ exams: [exam("late", "dsa", NOW + 45 * DAY)] }));
    expect(far.exams[0].size).toBe("collapsed");
  });

  it("enters exam season only when the nearest exam is ≤ 7 days away", () => {
    expect(buildTodayModel(base({ exams: [exam("a", "dsa", NOW + 7 * DAY)] })).season?.id).toBe("a");
    expect(buildTodayModel(base({ exams: [exam("a", "dsa", NOW + 7 * DAY + HOUR)] })).season).toBeUndefined();
    expect(buildTodayModel(base()).season).toBeUndefined();
    // season follows the nearest exam, not the first one listed
    const m = buildTodayModel(base({ exams: [exam("far", "dsa", NOW + 20 * DAY), exam("near", "thermo", NOW + 2 * DAY)] }));
    expect(m.season?.id).toBe("near");
  });

  it("merges coverage and the next material to revise from extras", () => {
    const extras: TodayExtras = {
      subjectCoverage: { thermo: { revised: 4, total: 6 }, dsa: { revised: 0, total: 0 } },
      examCoverage: { thermo: { revised: 4, total: 6, next: { id: "m5", title: "Unit 5.pdf", subjectId: "thermo" } } },
      examUnits: {},
      subjectUnits: {},
      lastStudied: {},
      resumeBySubject: {},
    };
    const m = buildTodayModel(base({ exams: [exam("thermo", "thermo", at(19))], extras }));
    expect(m.exams[0].coverage).toEqual({ revised: 4, total: 6 });
    expect(m.exams[0].next?.title).toBe("Unit 5.pdf");
    expect(m.subjects.map((s) => s.coverage)).toEqual([4 / 6, null, null]);
  });
});

describe("buildTodayModel — the exam card", () => {
  it("lists exams within 14 days, soonest first, each with its units", () => {
    const units = [{ groupId: "u1", name: "Unit 1", revised: 1, total: 2, next: { id: "m2", title: "B.pdf", subjectId: "thermo" } }];
    const m = buildTodayModel(
      base({
        exams: [exam("far", "maths", at(31)), exam("b", "dsa", at(26)), exam("a", "thermo", at(19))],
        extras: { ...EMPTY_EXTRAS, examUnits: { a: units } },
      }),
    );
    expect(m.examsSoon.map((e) => e.id)).toEqual(["a", "b"]); // 26 Nov is 10 days out; at(31) = 1 Dec is more than 14 days out
    expect(m.examsSoon[0].units).toEqual(units);
    expect(m.examsSoon[1].units).toEqual([]);
    expect(m.season?.id).toBe("a");
  });
});

describe("buildTodayModel — the register (subject rows)", () => {
  const occ = (id: string, subjectId: string, start: number, extra: object = {}) => ({ id, subjectId, start, end: start + 90 * MINUTE, status: "scheduled" as const, ...extra });
  const extras = (p: Partial<TodayExtras> = {}): TodayExtras => ({ ...EMPTY_EXTRAS, ...p });

  it("carries units, resume, last studied, exam and the next class (with its room) per subject", () => {
    const m = buildTodayModel(
      base({
        exams: [exam("thermo", "thermo", at(19))],
        occurrences: [occ("o1", "dsa", at(18, 10), { room: "B204" }), occ("o2", "dsa", at(17, 9))],
        extras: extras({
          subjectUnits: { thermo: [{ groupId: "u1", name: "Unit 1", revised: 2, total: 3 }] },
          lastStudied: { thermo: at(15, 20) },
          resumeBySubject: { thermo: { materialId: "m1", title: "Unit 1.pdf", page: 12 } },
        }),
      }),
    );
    const [thermo, dsa, maths] = m.subjects;
    expect(thermo.units).toEqual([{ groupId: "u1", name: "Unit 1", revised: 2, total: 3 }]);
    expect(thermo.resume).toEqual({ materialId: "m1", title: "Unit 1.pdf", page: 12 });
    expect(thermo.exam).toMatchObject({ id: "thermo", at: at(19) });
    expect(thermo.lastStudiedAt).toBe(at(15, 20));
    expect(dsa.nextClass).toEqual({ at: at(17, 9), room: undefined }); // earliest upcoming, not the first listed
    expect(maths).toMatchObject({ units: [], nextClass: undefined, exam: undefined, resume: undefined });
  });

  it("writes the status line: exam first, then class, then next class this week, then last studied", () => {
    const m = buildTodayModel(
      base({
        exams: [exam("thermo", "thermo", at(19))],
        occurrences: [occ("o1", "dsa", at(18, 10))],
        extras: extras({ lastStudied: { maths: at(14, 9) } }),
      }),
    );
    expect(m.subjects.map((s) => s.line)).toEqual(["exam in 3d", "next class Wed 10:00", "last studied 2 days ago"]);
  });

  it("describes how long ago a subject was studied", () => {
    expect(lastStudiedLine(NOW - HOUR, NOW)).toBe("studied today");
    expect(lastStudiedLine(NOW - DAY, NOW)).toBe("studied yesterday");
    expect(lastStudiedLine(NOW - 5 * DAY, NOW)).toBe("last studied 5 days ago");
  });

  it("gives every timeline class its subject and slot details for the popover", () => {
    const m = buildTodayModel(base({ occurrences: [occ("s1@2026-11-16", "dsa", at(16, 14), { slotId: "s1", kind: "lab", date: "2026-11-16", room: "B204", faculty: "Dr Rao" })] }));
    expect(m.classes[0]).toMatchObject({ subjectId: "dsa", slotId: "s1", kind: "lab", room: "B204", faculty: "Dr Rao", date: "2026-11-16" });
  });
});

describe("buildTodayModel — skipped classes", () => {
  const occ = (id: string, subjectId: string, start: number, extra: object = {}) => ({ id, subjectId, start, end: start + 90 * MINUTE, status: "scheduled" as const, ...extra });
  const skippedOcc = (id: string, subjectId: string, start: number) => occ(id, subjectId, start, { status: "cancelled" as const, exceptionId: `ex-${id}`, slotId: "s1", date: "2026-11-16" });

  it("keeps a skipped class on the ribbon (flagged, with its exception) but out of the counts", () => {
    const m = buildTodayModel(base({ occurrences: [occ("a", "dsa", at(16, 14)), occ("c", "thermo", at(16, 16))], skipped: [skippedOcc("b", "maths", at(16, 15))] }));
    expect(m.classes.map((c) => [c.id, c.status])).toEqual([["a", "scheduled"], ["b", "cancelled"], ["c", "scheduled"]]); // time order
    expect(m.classes[1]).toMatchObject({ exceptionId: "ex-b", subjectId: "maths", slotId: "s1" });
    expect(m.summary).toMatch(/^Two classes left/); // b is not counted
    expect(m.subjects.find((s) => s.id === "maths")?.nextClass).toBeUndefined(); // …and is not "next class"
    expect(m.week[0].classes.map((c) => c.id)).toEqual(["a", "b", "c"]);
  });

  it("is a no-op without skipped classes", () => {
    const m = buildTodayModel(base({ occurrences: [occ("a", "dsa", at(16, 14))] }));
    expect(m.classes.map((c) => c.status)).toEqual(["scheduled"]);
  });
});

describe("buildTodayModel — deadlines & timeline", () => {
  const dl = (id: string, dueAt: number, subjectId?: string, done = false) => ({ id, title: id, subjectId, dueAt, done });

  it("splits ahead vs overdue, hides done ones, tones by urgency and labels naturally", () => {
    const m = buildTodayModel(
      base({
        deadlines: [
          dl("hw3", at(16, 18), "dsa"),
          dl("rec", at(20, 17)),
          dl("late", NOW - 2 * HOUR),
          dl("done", at(16, 15), "dsa", true),
          dl("far", at(30, 12)),
        ],
      }),
    );
    expect(m.deadlines.map((d) => d.id)).toEqual(["hw3", "rec", "far"]);
    expect(m.overdue.map((d) => d.id)).toEqual(["late"]);
    expect(m.deadlines[0]).toMatchObject({ tone: "now", label: "today 18:00", subject: "Data Structures", color: "var(--subject-5)" });
    expect(m.deadlines[1]).toMatchObject({ tone: "near", label: "Fri 17:00" });
    expect(m.deadlines[2]).toMatchObject({ tone: "calm", label: "Mon 30 Nov" });
    expect(m.pins.map((p) => p.id)).toEqual(["hw3"]);
  });

  it("labels today / tomorrow / weekday / date", () => {
    expect(deadlineLabel(at(16, 9), NOW)).toBe("today 09:00");
    expect(deadlineLabel(at(17, 9), NOW)).toBe("tomorrow 09:00");
    expect(deadlineLabel(at(20, 9), NOW)).toBe("Fri 09:00");
    expect(deadlineLabel(at(25, 9), NOW)).toBe("Wed 25 Nov");
  });

  it("builds a rolling 7-day week and keeps cancelled classes out", () => {
    const occ = (id: string, day: number, h: number, status: "scheduled" | "cancelled" = "scheduled") => ({
      id,
      subjectId: "dsa",
      start: at(day, h),
      end: at(day, h + 1),
      status,
    });
    const m = buildTodayModel(base({ occurrences: [occ("a", 16, 9), occ("b", 16, 14), occ("c", 17, 9, "cancelled"), occ("d", 22, 10)] }));
    expect(m.week).toHaveLength(7);
    expect(m.week[0]).toMatchObject({ label: "Mon 16", isToday: true });
    expect(m.week[0].classes.map((c) => c.id)).toEqual(["a", "b"]);
    expect(m.week[1].classes).toEqual([]); // cancelled
    expect(m.week[6]).toMatchObject({ label: "Sun 22", isToday: false });
    expect(m.week[6].classes.map((c) => c.id)).toEqual(["d"]);
    expect(m.classes.map((c) => c.id)).toEqual(["a", "b"]);
  });

  it("is empty-state friendly with no data at all", () => {
    const m = buildTodayModel({ ...base(), subjects: [], hasTimetable: false, extras: EMPTY_EXTRAS });
    expect(m).toMatchObject({ exams: [], deadlines: [], overdue: [], pins: [], classes: [], subjects: [] });
    expect(m.season).toBeUndefined();
    expect(m.summary).toMatch(/Add your timetable/);
  });
});

describe("loadTodayExtras (real repositories)", () => {
  let repos: Repositories;
  let n = 0;
  beforeEach(() => {
    repos = createRepositories(new CadenceDB(`today-extras-${++n}`));
  });

  async function world() {
    const user = await repos.users.save({ name: "S", field: "engineering", discipline: "cse", year: 2, semester: 3, accent: "iris", theme: "dark", reducedMotion: false });
    const sem = await repos.semesters.create({ userId: user.id, label: "S", startDate: "2026-11-01", endDate: "2027-03-01", weekRotation: "none", firstWeekType: "A", holidays: [] });
    const [thermo, dsa] = await repos.subjects.bulkCreate(sem.id, [
      { name: "Thermo", color: "subject-1", glyph: "flask" },
      { name: "DSA", color: "subject-5", glyph: "network" },
    ]);
    return { sem, thermo, dsa };
  }
  const mat = (subjectId: string, title: string, groupId?: string) =>
    repos.materials.create({ subjectId, groupId, title, kind: "pdf", pageCount: 20, sizeBytes: 1 });

  it("returns empty extras before onboarding", async () => {
    expect(await loadTodayExtras(repos)).toEqual(EMPTY_EXTRAS);
  });

  it("computes per-subject coverage and per-exam syllabus coverage with the next material in reading order", async () => {
    const { thermo, dsa } = await world();
    const u1 = await repos.materialGroups.create({ subjectId: thermo.id, name: "Unit 1" });
    const u2 = await repos.materialGroups.create({ subjectId: thermo.id, name: "Unit 2" });
    const u3 = await repos.materialGroups.create({ subjectId: thermo.id, name: "Unit 3" });
    const a = await mat(thermo.id, "U1 notes", u1.id);
    const b = await mat(thermo.id, "U2 notes", u2.id);
    const b2 = await mat(thermo.id, "U2 slides", u2.id);
    await mat(thermo.id, "U3 notes", u3.id);
    await mat(thermo.id, "Loose scan"); // unsorted
    await repos.materials.setRevision(a.id, "revised");
    await repos.materials.setRevision(b.id, "revised");
    // exam covers Units 2 and 3 only
    const ex = await repos.exams.create({ subjectId: thermo.id, title: "Mid", kind: "midterm", startsAt: NOW + 3 * DAY, syllabusGroupIds: [u2.id, u3.id] });
    // exam without a syllabus → whole subject counts
    const all = await repos.exams.create({ subjectId: dsa.id, title: "DSA mid", kind: "midterm", startsAt: NOW + 5 * DAY });
    await mat(dsa.id, "Arrays");
    const archived = await repos.exams.create({ subjectId: thermo.id, title: "Old", kind: "quiz", startsAt: NOW + DAY });
    await repos.exams.setStatus(archived.id, "archived");

    const x = await loadTodayExtras(repos);
    expect(x.subjectCoverage[thermo.id]).toEqual({ revised: 2, total: 5 });
    expect(x.subjectCoverage[dsa.id]).toEqual({ revised: 0, total: 1 });
    expect(x.examCoverage[ex.id]).toMatchObject({ revised: 1, total: 3 }); // U2 notes revised; U2 slides + U3 not
    expect(x.examCoverage[ex.id].next?.id).toBe(b2.id); // reading order: U2 slides before U3
    expect(x.examCoverage[all.id]).toMatchObject({ revised: 0, total: 1, next: { title: "Arrays" } });
    expect(x.examCoverage[archived.id]).toBeUndefined();

    // marking everything in scope revised leaves nothing "next"
    for (const m of await repos.materials.listBySubject(thermo.id)) await repos.materials.setRevision(m.id, "revised");
    const done = await loadTodayExtras(repos);
    expect(done.examCoverage[ex.id]).toMatchObject({ revised: 3, total: 3, next: undefined });
  });

  it("lists each subject's units in order with revised/total, last studied, and a per-subject resume", async () => {
    const { thermo, dsa } = await world();
    const u2 = await repos.materialGroups.create({ subjectId: thermo.id, name: "Unit 2" });
    const u1 = await repos.materialGroups.create({ subjectId: thermo.id, name: "Unit 1" });
    await repos.materialGroups.reorder([u1.id, u2.id]);
    const a = await mat(thermo.id, "A", u1.id);
    await mat(thermo.id, "B", u1.id);
    await mat(thermo.id, "C", u2.id);
    await mat(thermo.id, "Loose"); // unsorted: in the subject coverage, in no unit
    const d = await mat(dsa.id, "Arrays");
    await repos.materials.setRevision(a.id, "revised");

    let x = await loadTodayExtras(repos);
    expect(x.subjectUnits[thermo.id].map((u) => [u.name, u.revised, u.total])).toEqual([["Unit 1", 1, 2], ["Unit 2", 0, 1]]);
    expect(x.subjectUnits[dsa.id]).toEqual([]);
    expect(x.lastStudied).toEqual({});
    expect(x.resumeBySubject).toEqual({});

    await repos.materials.setLastPage(a.id, 9);
    const s1 = await repos.studySessions.start(a.id);
    await repos.studySessions.end(s1.id, [9]);
    await new Promise((r) => setTimeout(r, 5));
    const s2 = await repos.studySessions.start(d.id);
    await repos.studySessions.end(s2.id, [1]);
    x = await loadTodayExtras(repos);
    expect(x.resumeBySubject[thermo.id]).toEqual({ materialId: a.id, title: "A", page: 9 });
    expect(x.resumeBySubject[dsa.id]).toMatchObject({ materialId: d.id });
    expect(x.lastStudied[dsa.id]).toBeGreaterThan(x.lastStudied[thermo.id]);

    // deleting the material removes its sessions, so the subject has no resume or last-studied again
    await repos.materials.remove(d.id);
    x = await loadTodayExtras(repos);
    expect(x.resumeBySubject[dsa.id]).toBeUndefined();
    expect(x.lastStudied[dsa.id]).toBeUndefined();
  });

  it("lists an exam's units (only the syllabus ones, or the whole subject) with the next PDF in each", async () => {
    const { thermo, dsa } = await world();
    const u1 = await repos.materialGroups.create({ subjectId: thermo.id, name: "Unit 1" });
    const u2 = await repos.materialGroups.create({ subjectId: thermo.id, name: "Unit 2" });
    const u3 = await repos.materialGroups.create({ subjectId: thermo.id, name: "Unit 3" });
    const a = await mat(thermo.id, "A", u1.id);
    const b1 = await mat(thermo.id, "B1", u2.id);
    const b2 = await mat(thermo.id, "B2", u2.id);
    await mat(thermo.id, "C", u3.id);
    await mat(dsa.id, "Loose"); // a subject with no units at all
    await repos.materials.setRevision(a.id, "revised");
    await repos.materials.setRevision(b1.id, "revised");
    const partial = await repos.exams.create({ subjectId: thermo.id, title: "Mid", kind: "midterm", startsAt: NOW + 3 * DAY, syllabusGroupIds: [u1.id, u2.id] });
    const whole = await repos.exams.create({ subjectId: thermo.id, title: "Final", kind: "final", startsAt: NOW + 9 * DAY });
    const flat = await repos.exams.create({ subjectId: dsa.id, title: "DSA", kind: "quiz", startsAt: NOW + 4 * DAY });

    let x = await loadTodayExtras(repos);
    expect(x.examUnits[partial.id].map((u) => [u.name, u.revised, u.total, u.next?.id])).toEqual([["Unit 1", 1, 1, undefined], ["Unit 2", 1, 2, b2.id]]);
    expect(x.examUnits[whole.id].map((u) => u.name)).toEqual(["Unit 1", "Unit 2", "Unit 3"]);
    expect(x.examUnits[flat.id]).toEqual([]);

    // revising the last PDF of Unit 2 completes that tick and leaves nothing next in it
    await repos.materials.setRevision(b2.id, "revised");
    x = await loadTodayExtras(repos);
    expect(x.examUnits[partial.id][1]).toMatchObject({ revised: 2, total: 2, next: undefined });
  });

  it("resumes the latest study session at the last page, and ignores deleted materials", async () => {
    const { thermo } = await world();
    const m1 = await mat(thermo.id, "Unit 4.pdf");
    const m2 = await mat(thermo.id, "Unit 5.pdf");
    await repos.materials.setLastPage(m1.id, 37);
    const s1 = await repos.studySessions.start(m1.id);
    await repos.studySessions.end(s1.id, [36, 37]);
    expect((await loadTodayExtras(repos)).resume).toMatchObject({ title: "Unit 4.pdf", page: 37, pageCount: 20, subjectName: "Thermo" });

    await new Promise((r) => setTimeout(r, 5));
    const s2 = await repos.studySessions.start(m2.id);
    await repos.studySessions.end(s2.id, [1]);
    expect((await loadTodayExtras(repos)).resume?.materialId).toBe(m2.id);

    // deleting a material deletes its sessions, so Resume falls back to the previous one…
    await repos.materials.remove(m2.id);
    expect((await loadTodayExtras(repos)).resume).toMatchObject({ title: "Unit 4.pdf", page: 37 });
    // …and disappears entirely when no session has a live material (never a dead link)
    await repos.materials.remove(m1.id);
    expect((await loadTodayExtras(repos)).resume).toBeUndefined();
  });
});

describe("the ledger's filters", () => {
  const dl = (id: string, dueAt: number, extra: object = {}) => ({ id, title: id, subjectId: "dsa", dueAt, done: false, ...extra });
  const model = () =>
    buildTodayModel(
      base({
        deadlines: [dl("far", at(30)), dl("week", at(20)), dl("today", at(16, 18)), dl("old1", at(14, 9)), dl("old2", at(15, 9), { kind: "quiz", notes: "bring a calculator" }), dl("done", at(17), { done: true })],
      }),
    );

  it("orders overdue first (oldest first), then by due time, and carries kind and notes", () => {
    const m = model();
    const rows = ledgerRows(m.deadlines, m.overdue);
    expect(rows.map((r) => [r.id, r.late])).toEqual([["old1", true], ["old2", true], ["today", false], ["week", false], ["far", false]]);
    expect(rows[1]).toMatchObject({ kind: "quiz", notes: "bring a calculator" });
  });

  it("filters All / Overdue / This week, and counts them from every row", () => {
    const m = model();
    const rows = ledgerRows(m.deadlines, m.overdue);
    expect(applyLedgerFilter(rows, "All", NOW).map((r) => r.id)).toHaveLength(5);
    expect(applyLedgerFilter(rows, "Overdue", NOW).map((r) => r.id)).toEqual(["old1", "old2"]);
    // 7 days from Mon 16 Nov 12:00 is Mon 23 Nov 12:00: "week" (20 Nov) is in, "far" (30 Nov) is out, overdue is not "this week"
    expect(applyLedgerFilter(rows, "This week", NOW).map((r) => r.id)).toEqual(["today", "week"]);
    expect(ledgerCounts(rows, NOW)).toEqual({ All: 5, Overdue: 2, "This week": 2 });
  });

  it("counts update as items are completed (done items vanish from every count)", () => {
    const withoutToday = buildTodayModel(base({ deadlines: [dl("week", at(20)), dl("old1", at(14, 9))] }));
    expect(ledgerCounts(ledgerRows(withoutToday.deadlines, withoutToday.overdue), NOW)).toEqual({ All: 2, Overdue: 1, "This week": 1 });
  });
});
