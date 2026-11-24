import { describe, expect, it } from "vitest";
import { addDays, startOfDay } from "date-fns";
import { buildTasks } from "@/lib/today/tasks";
import { buildTiles } from "@/lib/today/tiles";
import { parseViewDate, referenceNow, relativeDayLabel, stepViewDate, viewDateParam } from "@/lib/today/date-view";
import { viewSummary } from "@/lib/today/summary";
import { buildTodayModel } from "@/lib/today/model";
import { CHART_NOW, DEADLINES, EXAMS, GROUPS, HISTORY, MATERIALS, SEMESTER, SUBJECTS } from "@/lib/dev/chart-fixtures";

const NOW = CHART_NOW; // Tue 24 Nov 2026, 15:00
const H = 3_600_000;
const D = 24 * H;
const at = (dayOffset: number, hour: number) => addDays(startOfDay(NOW), dayOffset).getTime() + hour * H;

const subjects = [
  { id: "a", name: "Thermodynamics", color: "subject-1" },
  { id: "b", name: "Data Structures", color: "subject-2" },
] as never[];
const dl = (id: string, dueAt: number, subjectId = "a", done = false) => ({ id, title: `Task ${id}`, subjectId, dueAt, done });
const ex = (id: string, startsAt: number, subjectId = "a") => ({ id, subjectId, title: `Exam ${id}`, startsAt, status: "upcoming" as const });

describe("today's tasks (A3): real deadlines and exams, by urgency", () => {
  it("orders overdue, today, a close exam, then this week, and soonest first inside each", () => {
    const { rows } = buildTasks({
      now: NOW,
      subjects,
      deadlines: [dl("week", at(5, 10)), dl("today-late", at(0, 20)), dl("today-early", at(0, 17)), dl("over-old", at(-3, 9)), dl("over-new", at(-1, 9))],
      exams: [ex("e", at(2, 10))],
      limit: 10,
    });
    expect(rows.map((r) => r.id)).toEqual(["over-old", "over-new", "today-early", "today-late", "e", "week"]);
    expect(rows.map((r) => r.chip.label)).toEqual(["Overdue", "Overdue", "Today", "Today", "Exam in 2d", "This week"]);
    expect(rows.map((r) => r.chip.tone)).toEqual(["now", "now", "near", "near", "near", "faint"]);
  });

  it("leaves out what is done, what is later than a week, and exams more than 3 days away", () => {
    const { rows, total } = buildTasks({ now: NOW, subjects, deadlines: [dl("done", at(0, 17), "a", true), dl("far", at(12, 9))], exams: [ex("far-exam", at(5, 9))] });
    expect(rows).toEqual([]);
    expect(total).toBe(0);
  });

  it("turns a close exam into a Revise task that opens the next PDF to revise, or the subject", () => {
    const withNext = buildTasks({ now: NOW, subjects, deadlines: [], exams: [ex("e", at(1, 10))], nextFor: { e: { id: "m9", subjectId: "a" } } }).rows[0];
    expect(withNext).toMatchObject({ title: "Revise Thermodynamics", kind: "exam", href: "/subjects/a/study/m9", completable: false });
    expect(withNext.chip.label).toBe("Exam tomorrow");
    const without = buildTasks({ now: NOW, subjects, deadlines: [], exams: [ex("e", at(0, 18))] }).rows[0];
    expect(without.href).toBe("/subjects/a");
    expect(without.chip.label).toBe("Exam today");
  });

  it("caps the tile at five rows and still reports how many there are", () => {
    const deadlines = Array.from({ length: 8 }, (_, n) => dl(`d${n}`, at(0, 16 + (n % 5))));
    const r = buildTasks({ now: NOW, subjects, deadlines, exams: [] });
    expect(r.rows).toHaveLength(5);
    expect(r.total).toBe(8);
  });

  it("only deadlines can be ticked", () => {
    const { rows } = buildTasks({ now: NOW, subjects, deadlines: [dl("d", at(0, 17))], exams: [ex("e", at(1, 9))] });
    expect(rows.find((r) => r.id === "d")?.completable).toBe(true);
    expect(rows.find((r) => r.id === "e")?.completable).toBe(false);
  });

  it("on another day lists what falls on that day, read-only", () => {
    const { rows } = buildTasks({ now: NOW, subjects, date: startOfDay(at(2, 0)).getTime(), deadlines: [dl("x", at(2, 11)), dl("y", at(3, 11))], exams: [ex("e", at(2, 14))] });
    expect(rows.map((r) => r.id)).toEqual(["e", "x"]);
    expect(rows.every((r) => !r.completable)).toBe(true);
  });
});

describe("?date= helpers", () => {
  it("reads a real date that is not today, and ignores the rest", () => {
    expect(parseViewDate("2026-11-26", NOW)).toBe(startOfDay(at(2, 0)).getTime());
    expect(parseViewDate("2026-11-24", NOW)).toBeUndefined();
    for (const bad of [null, "", "tomorrow", "2026-02-31", "2026-13-01", "26-11-24", "2026-1-5"]) expect(parseViewDate(bad, NOW)).toBeUndefined();
  });

  it("makes the parameter for a day, and none for today", () => {
    expect(viewDateParam(at(2, 0), NOW)).toBe("2026-11-26");
    expect(viewDateParam(NOW, NOW)).toBeNull();
  });

  it("steps a day at a time from today or from the day shown", () => {
    expect(stepViewDate(undefined, NOW, 1)).toBe(startOfDay(at(1, 0)).getTime());
    expect(stepViewDate(startOfDay(at(2, 0)).getTime(), NOW, -2)).toBe(startOfDay(NOW).getTime());
  });

  it("measures a future day from its first moment and a past day from its last", () => {
    const future = startOfDay(at(2, 0)).getTime();
    const past = startOfDay(at(-2, 0)).getTime();
    expect(referenceNow(future, NOW)).toBe(future);
    expect(referenceNow(past, NOW)).toBe(past + D - 1);
    expect(referenceNow(undefined, NOW)).toBe(NOW);
  });

  it("names a day for the banner", () => {
    expect(relativeDayLabel(at(1, 0), NOW)).toBe("Tomorrow");
    expect(relativeDayLabel(at(-1, 0), NOW)).toBe("Yesterday");
    expect(relativeDayLabel(at(3, 0), NOW)).toBe("Fri 27 Nov");
  });

  it("summarises another day in plain words", () => {
    const base = { date: at(1, 0), now: NOW, hasTimetable: true };
    expect(viewSummary({ ...base, classes: 2, due: 1, exams: 0 })).toBe("Two classes. One deadline due.");
    expect(viewSummary({ ...base, classes: 0, due: 0, exams: 1 })).toBe("No classes. One exam.");
    expect(viewSummary({ ...base, hasTimetable: false, classes: 0, due: 0, exams: 0 })).toBe("Nothing on it yet.");
  });
});

describe("today's tiles come from the same analytics as the charts", () => {
  const tiles = (over: Partial<Parameters<typeof buildTiles>[0]["tiles"] & object> = {}) =>
    buildTiles({
      now: NOW,
      subjects: SUBJECTS,
      tiles: { semester: { startDate: SEMESTER.startDate, endDate: SEMESTER.endDate }, groups: GROUPS, materials: MATERIALS as never, sessions: HISTORY.sessions, focus: HISTORY.focus, ...over },
    });

  it("has a semester ring from dates and revision, and units completed of units with PDFs", () => {
    const t = tiles();
    expect(t.semester?.time.week).toBeGreaterThan(0);
    expect(t.semester?.revision.total).toBeGreaterThan(0);
    expect(t.academic?.completed).toBeLessThanOrEqual(t.academic?.total ?? 0);
    expect(t.academic?.share).toBeCloseTo((t.academic?.completed ?? 0) / (t.academic?.total ?? 1));
  });

  it("makes a donut of at most three subjects plus Others, with their own revised share", () => {
    const t = tiles();
    expect(t.overview.length).toBeGreaterThan(0);
    expect(t.overview.length).toBeLessThanOrEqual(4);
    for (const s of t.overview) expect(s.revised).toBeGreaterThanOrEqual(0);
  });

  it("gives seven days of reading, the last one today", () => {
    const t = tiles();
    expect(t.week.days).toHaveLength(7);
    expect(t.week.days.filter((d) => d.isToday)).toHaveLength(1);
    expect(t.week.days[6].isToday).toBe(true);
    expect(t.week.any).toBe(true);
  });

  it("lists the three PDFs most recently opened, each once, newest first", () => {
    const t = tiles();
    expect(t.recent.length).toBeLessThanOrEqual(3);
    const times = t.recent.map((r) => r.lastOpenedAt);
    expect([...times].sort((a, b) => b - a)).toEqual(times);
    expect(new Set(t.recent.map((r) => r.id)).size).toBe(t.recent.length);
  });

  it("says nothing (empty, never zeros) with no data", () => {
    const t = buildTiles({ now: NOW, subjects: SUBJECTS, tiles: { groups: [], materials: [], sessions: [], focus: [] } });
    expect(t.semester).toBeUndefined();
    expect(t.academic).toBeUndefined();
    expect(t.overview).toEqual([]);
    expect(t.week.any).toBe(false);
    expect(t.recent).toEqual([]);
    expect(buildTiles({ now: NOW, subjects: SUBJECTS }).week.days).toEqual([]);
  });
});

describe("buildTodayModel with a viewed day", () => {
  const base = { now: NOW, subjects: SUBJECTS.map((s) => ({ ...s, glyph: "sigma" })), exams: EXAMS, deadlines: DEADLINES.map((d, n) => ({ ...d, id: `dl${n}`, title: `Deadline ${n}` })) as never, occurrences: [], skipped: [], hasTimetable: true };
  it("carries the tasks, the tiles and, for another day, the viewing marker and a reference instant", () => {
    const today = buildTodayModel(base);
    expect(today.viewing).toBeUndefined();
    expect(today.refNow).toBe(NOW);
    const day = startOfDay(at(2, 0)).getTime();
    const other = buildTodayModel({ ...base, viewDate: day });
    expect(other.viewing).toEqual({ date: day });
    expect(other.refNow).toBe(day);
    expect(other.tasks.rows.every((r) => !r.completable)).toBe(true);
  });
});

import { nextClass } from "@/lib/today/tiles";

describe("the Next class tile", () => {
  const cls = (id: string, start: number, end: number, status?: string) => ({ subjectId: id, title: id, color: "var(--subject-1)", start, end, status });
  const deck = [{ id: "z", name: "Zoology", color: "subject-2", nextClass: { at: at(2, 9), room: "B1" } }];
  it("is the class in progress, then the next one today with its minutes", () => {
    const classes = [cls("a", at(0, 9), at(0, 10)), cls("b", at(0, 14), at(0, 15)), cls("c", at(0, 15) + 25 * 60_000, at(0, 17))];
    expect(nextClass({ now: at(0, 14) + 10 * 60_000, viewing: false, classes, subjects: [] })).toMatchObject({ subjectId: "b", state: "now" });
    expect(nextClass({ now: at(0, 15) + 5 * 60_000, viewing: false, classes, subjects: [] })).toMatchObject({ subjectId: "c", state: "soon", minutes: 20 });
  });
  it("skips a skipped class, falls to a later day, and says nothing with no timetable", () => {
    const classes = [cls("a", at(0, 16), at(0, 17), "cancelled")];
    expect(nextClass({ now: NOW, viewing: false, classes, subjects: deck })).toMatchObject({ subjectId: "z", state: "later", room: "B1" });
    expect(nextClass({ now: NOW, viewing: false, classes: [], subjects: [] })).toBeUndefined();
  });
  it("on another day is that day's first class", () => {
    const classes = [cls("b", at(2, 11), at(2, 12)), cls("a", at(2, 9), at(2, 10))];
    expect(nextClass({ now: NOW, viewing: true, classes, subjects: deck })).toMatchObject({ subjectId: "a", state: "first" });
    expect(nextClass({ now: NOW, viewing: true, classes: [], subjects: deck })).toBeUndefined();
  });
});
