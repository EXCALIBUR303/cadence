import { describe, expect, it } from "vitest";
import type { Subject, TimetableSlot } from "@/lib/db/types";
import {
  conflictsFor,
  gridRange,
  isHHmm,
  layoutDay,
  minutesToY,
  moveSlotTimes,
  paintRange,
  resizeSlotEnd,
  toHHmm,
  toMinutes,
  visibleDays,
  weekFiltersMeet,
  yToMinutes,
} from "@/lib/schedule/grid";
import {
  aliasFor,
  fitTrace,
  matchSubject,
  normalizeLabel,
  panTrace,
  parseLabel,
  parseTrace,
  placeCorner,
  snapOffset,
  snapPoint,
  withAlias,
  zoomTrace,
} from "@/lib/schedule/trace";
import {
  emptyDeadlineForm,
  emptyExamForm,
  examToForm,
  holidayRange,
  parseDeadlineForm,
  parseExamForm,
  parseSemesterForm,
} from "@/lib/schedule/forms";

const slot = (p: Partial<TimetableSlot> & Pick<TimetableSlot, "start" | "end">): TimetableSlot => ({
  id: p.id ?? `${p.dayOfWeek ?? 1}-${p.start}-${p.weekFilter ?? "all"}`,
  semesterId: "sem",
  subjectId: "s1",
  dayOfWeek: 1,
  kind: "lecture",
  weekFilter: "all",
  ...p,
});

const subject = (name: string, extra: Partial<Subject> = {}): Subject => ({
  id: name,
  semesterId: "sem",
  name,
  color: "subject-1",
  glyph: "book",
  order: 0,
  archived: false,
  createdAt: 0,
  updatedAt: 0,
  ...extra,
});

describe("time helpers", () => {
  it("round-trips minutes and HH:mm", () => {
    expect(toMinutes("09:30")).toBe(570);
    expect(toHHmm(570)).toBe("09:30");
    expect(toHHmm(99999)).toBe("23:59");
    expect(isHHmm("09:30")).toBe(true);
    expect(isHHmm("9:30")).toBe(false);
    expect(isHHmm("24:00")).toBe(false);
  });
});

describe("grid geometry", () => {
  const range = { startMin: 480, endMin: 1080 };
  it("maps minutes ↔ pixels with snapping and clamping", () => {
    expect(minutesToY(540, range, 60)).toBe(60);
    expect(yToMinutes(60, range, 60)).toBe(540);
    expect(yToMinutes(62, range, 60)).toBe(540); // snaps to 5 min
    expect(yToMinutes(-50, range, 60)).toBe(480);
    expect(yToMinutes(9999, range, 60)).toBe(1080);
  });
  it("grows the visible range around early/late classes and shows Sunday only when used", () => {
    expect(gridRange([])).toEqual({ startMin: 480, endMin: 1080 });
    expect(gridRange([{ start: "07:30", end: "09:00" }, { start: "17:00", end: "19:10" }])).toEqual({ startMin: 420, endMin: 1200 });
    expect(visibleDays([], false)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(visibleDays([{ dayOfWeek: 0 }], false)).toEqual([1, 2, 3, 4, 5, 6, 0]);
    expect(visibleDays([], true)).toContain(0);
  });
  it("paints the swept range in either direction; a click paints an hour", () => {
    expect(paintRange(60, 150, range, 60)).toEqual({ start: "09:00", end: "10:30" });
    expect(paintRange(150, 60, range, 60)).toEqual({ start: "09:00", end: "10:30" });
    expect(paintRange(120, 122, range, 60)).toEqual({ start: "10:00", end: "11:00" });
    // near the bottom edge the hour is pulled back inside the grid
    expect(paintRange(599, 600, range, 60)).toEqual({ start: "17:00", end: "18:00" });
  });
  it("moves and resizes without leaving the day or collapsing", () => {
    expect(moveSlotTimes("09:00", "10:00", 62)).toEqual({ start: "10:00", end: "11:00" });
    expect(moveSlotTimes("00:30", "01:30", -600)).toEqual({ start: "00:00", end: "01:00" });
    expect(resizeSlotEnd("09:00", "10:00", 30)).toEqual({ start: "09:00", end: "10:30" });
    expect(resizeSlotEnd("09:00", "10:00", -300)).toEqual({ start: "09:00", end: "09:15" });
  });
});

describe("conflicts and layout", () => {
  it("A and B weeks never conflict; 'all' conflicts with both", () => {
    expect(weekFiltersMeet("A", "B")).toBe(false);
    expect(weekFiltersMeet("all", "B")).toBe(true);
    const a = slot({ start: "09:00", end: "10:00", weekFilter: "A" });
    const b = slot({ start: "09:30", end: "10:30", weekFilter: "B" });
    const all = slot({ start: "09:30", end: "10:30", weekFilter: "all", id: "x" });
    expect(conflictsFor(b, [a])).toEqual([]);
    expect(conflictsFor(all, [a, b])).toHaveLength(2);
  });
  it("touching slots don't conflict; other days don't conflict", () => {
    const a = slot({ start: "09:00", end: "10:00" });
    expect(conflictsFor(slot({ start: "10:00", end: "11:00" }), [a])).toEqual([]);
    expect(conflictsFor(slot({ start: "09:30", end: "10:30", dayOfWeek: 2 }), [a])).toEqual([]);
  });
  it("lays overlapping slots side by side and leaves the rest full width", () => {
    const placed = layoutDay([
      slot({ id: "a", start: "09:00", end: "11:00" }),
      slot({ id: "b", start: "10:00", end: "11:30" }),
      slot({ id: "c", start: "13:00", end: "14:00" }),
    ]);
    const byId = Object.fromEntries(placed.map((p) => [p.slot.id, p]));
    expect(byId.a).toMatchObject({ col: 0, cols: 2 });
    expect(byId.b).toMatchObject({ col: 1, cols: 2 });
    expect(byId.c).toMatchObject({ col: 0, cols: 1 });
  });
  it("reuses a freed column", () => {
    const placed = layoutDay([
      slot({ id: "a", start: "09:00", end: "10:00" }),
      slot({ id: "b", start: "09:00", end: "12:00" }),
      slot({ id: "c", start: "10:00", end: "11:00" }),
    ]);
    const byId = Object.fromEntries(placed.map((p) => [p.slot.id, p]));
    expect(byId.c.col).toBe(0);
    expect(byId.c.cols).toBe(2);
  });
});

describe("abbreviation memory", () => {
  const subjects = [
    subject("Data Structures and Algorithms", { code: "CS201" }),
    subject("Database Management Systems"),
    subject("Engineering Mathematics III"),
    subject("Thermodynamics"),
  ];
  it("parses kind suffixes and rooms", () => {
    expect(parseLabel("DSA-L")).toEqual({ base: "DSA", kind: "lab", room: undefined });
    expect(parseLabel("DSA Lab")).toMatchObject({ base: "DSA", kind: "lab" });
    expect(parseLabel("Maths tut @ B204")).toEqual({ base: "Maths", kind: "tutorial", room: "B204" });
    expect(parseLabel("ML")).toEqual({ base: "ML", kind: undefined, room: undefined }); // not "M" + lab
    expect(parseLabel("Lab")).toMatchObject({ base: "Lab" }); // a bare suffix stays a name
  });
  it("matches by code, initials, then prefix, and refuses ambiguity", () => {
    expect(matchSubject("CS201", subjects)?.subject.name).toMatch(/Data Structures/);
    expect(matchSubject("DSA-L", subjects)?.subject.name).toMatch(/Data Structures/);
    expect(matchSubject("thermo", subjects)?.subject.name).toBe("Thermodynamics");
    expect(matchSubject("Data", subjects)).toBeUndefined(); // two subjects start with "data"
    expect(matchSubject("xyz", subjects)).toBeUndefined();
    expect(matchSubject("  ", subjects)).toBeUndefined();
  });
  it("a learned alias wins, and is remembered once", () => {
    const learned = subjects.map((s) => (s.name.startsWith("Engineering") ? { ...s, aliases: ["maths"] } : s));
    expect(matchSubject("Maths-T", learned)?.subject.name).toMatch(/Engineering/);
    expect(aliasFor("DSA-L")).toBe("dsa");
    expect(aliasFor("A")).toBeUndefined();
    expect(withAlias({ aliases: ["dsa"] }, "dsa")).toEqual(["dsa"]);
    expect(normalizeLabel("B2 Lab!")).toBe("b2lab");
  });
});

describe("photo layer", () => {
  const rect = (x: number, y: number, w: number, h: number) => [
    { x, y },
    { x: x + w, y },
    { x: x + w, y: y + h },
    { x, y: y + h },
  ];

  it("fits the photo to the grid width, as a rectangle of four corners", () => {
    expect(fitTrace(1.5).corners).toEqual(rect(0, 0, 1, 1.5));
    // taller than the grid: scaled down uniformly to fit inside it
    const fit = fitTrace(1.5, 0.75).corners;
    expect(fit[2].x).toBeCloseTo(0.5);
    expect(fit[2].y).toBeCloseTo(0.75);
    expect(fitTrace(0.5, 0.75).corners).toEqual(rect(0, 0, 1, 0.5));
  });

  it("loads a transform saved before stage 9 (a box) as a rectangle", () => {
    const old = JSON.stringify({ x: 0.1, y: -0.2, w: 0.8, h: 0.5, opacity: 0.6 });
    expect(parseTrace(old)).toEqual({ corners: rect(0.1, -0.2, 0.8, 0.5), opacity: 0.6 });
    // still clamped as before
    expect(parseTrace(JSON.stringify({ x: 0.1, y: -0.2, w: 99, h: 0.5, opacity: 5 }))).toEqual({ corners: rect(0.1, -0.2, 5, 0.5), opacity: 0.9 });
  });

  it("parses four corners, and falls back to a fitted photo for anything odd", () => {
    const corners = [{ x: 0.05, y: 0.02 }, { x: 0.97, y: 0 }, { x: 1, y: 1.3 }, { x: 0, y: 1.25 }];
    expect(parseTrace(JSON.stringify({ corners, opacity: 0.5 }))).toEqual({ corners, opacity: 0.5 });
    expect(parseTrace(null, 2)).toEqual(fitTrace(2));
    expect(parseTrace("nope", 2)).toEqual(fitTrace(2));
    expect(parseTrace(JSON.stringify({ corners: corners.slice(0, 3) }), 2).corners).toEqual(fitTrace(2).corners);
    // crossed corners would turn the photo inside out
    const crossed = [corners[0], corners[2], corners[1], corners[3]];
    expect(parseTrace(JSON.stringify({ corners: crossed, opacity: 0.3 }), 2)).toEqual({ ...fitTrace(2), opacity: 0.3 });
  });

  it("pans all four corners by pixels relative to the grid width", () => {
    const t = panTrace(fitTrace(1), 50, -20, 500);
    expect(t.corners[0].x).toBeCloseTo(0.1);
    expect(t.corners[0].y).toBeCloseTo(-0.04);
    expect(t.corners[2].x).toBeCloseTo(1.1);
  });

  it("moves one corner, but never folds the photo over itself", () => {
    const t = fitTrace(1);
    const moved = placeCorner(t, 1, 450, 25, 500);
    expect(moved.corners[1]).toEqual({ x: 0.9, y: 0.05 });
    expect(moved.corners[0]).toEqual(t.corners[0]);
    expect(placeCorner(t, 1, -100, 400, 500)).toBe(t); // top-right dragged past the bottom-left
  });

  it("zooms about the cursor so the spot under it stays put", () => {
    const t = { corners: rect(0.04, 0.06, 1, 1.2), opacity: 0.5 } as ReturnType<typeof fitTrace>;
    const z = zoomTrace(t, 2, 200, 300, 500);
    // the cursor's spot, as a fraction of the photo, before and after
    const fx = (200 / 500 - t.corners[0].x) / (t.corners[1].x - t.corners[0].x);
    const fx2 = (200 / 500 - z.corners[0].x) / (z.corners[1].x - z.corners[0].x);
    expect(fx2).toBeCloseTo(fx);
    expect(z.corners[1].x - z.corners[0].x).toBeCloseTo(2);
  });

  it("pulls a corner within 12 px onto the nearest grid intersection", () => {
    const g = { width: 500, height: 560, cols: 5, rowH: 56 };
    expect(snapPoint({ x: 104, y: 60 }, g)).toEqual({ x: 100, y: 56 });
    expect(snapPoint({ x: 120, y: 80 }, g)).toBeNull();
    expect(snapPoint({ x: 505, y: 563 }, g)).toEqual({ x: 500, y: 560 }); // the outer edge counts
    // a whole photo moves by the smallest pull among its corners
    expect(snapOffset([{ x: 3, y: 2 }, { x: 207, y: 0 }, { x: 205, y: 118 }, { x: 0, y: 120 }], g)).toEqual({ x: -3, y: -2 });
  });
});

describe("forms", () => {
  const NOW = new Date(2026, 10, 17, 9, 0).getTime();
  it("builds an exam from the dialog fields", () => {
    const f = { ...emptyExamForm("s1", NOW), date: "2026-11-24", time: "10:00", durationMin: "120", venue: " Hall B " };
    const r = parseExamForm(f);
    expect(r.ok && r.value.startsAt).toBe(new Date(2026, 10, 24, 10, 0).getTime());
    expect(r.ok && r.value.venue).toBe("Hall B");
    // and back again for editing
    if (r.ok) expect(examToForm({ ...r.value, id: "e", status: "upcoming" })).toMatchObject({ date: "2026-11-24", time: "10:00", durationMin: "120" });
  });
  it("explains what's wrong with an exam", () => {
    const base = emptyExamForm("s1", NOW);
    expect(parseExamForm({ ...base, subjectId: "" })).toMatchObject({ ok: false, field: "subjectId" });
    expect(parseExamForm({ ...base, title: " " })).toMatchObject({ ok: false, field: "title" });
    expect(parseExamForm({ ...base, date: "2026-02-30" })).toMatchObject({ ok: false, field: "date" });
    expect(parseExamForm({ ...base, durationMin: "2" })).toMatchObject({ ok: false, field: "durationMin" });
    expect(parseExamForm({ ...base, durationMin: "" })).toMatchObject({ ok: true });
  });
  it("builds deadlines with an optional subject", () => {
    const f = { ...emptyDeadlineForm("", NOW), title: "HW3" };
    const r = parseDeadlineForm(f);
    expect(r.ok && r.value.subjectId).toBeUndefined();
    expect(parseDeadlineForm({ ...f, title: "" })).toMatchObject({ ok: false, field: "title" });
  });
  it("validates semester dates", () => {
    const ok = { label: "Sem 5", startDate: "2026-08-01", endDate: "2026-12-15", weekRotation: "none" as const, firstWeekType: "A" as const };
    expect(parseSemesterForm(ok).ok).toBe(true);
    expect(parseSemesterForm({ ...ok, endDate: "2026-07-01" })).toMatchObject({ ok: false, field: "endDate" });
    expect(parseSemesterForm({ ...ok, label: "" })).toMatchObject({ ok: false, field: "label" });
  });
  it("expands a holiday range, with a sanity cap", () => {
    const r = holidayRange("2026-11-07", "2026-11-09");
    expect(r.ok && r.value).toEqual(["2026-11-07", "2026-11-08", "2026-11-09"]);
    expect(holidayRange("2026-11-09", "2026-11-07").ok).toBe(false);
    expect(holidayRange("2026-01-01", "2026-12-31").ok).toBe(false);
  });
});

import { groupConsecutive } from "@/lib/schedule/forms";
describe("holiday grouping", () => {
  it("groups consecutive days into ranges", () => {
    expect(groupConsecutive(["2026-11-09", "2026-11-07", "2026-11-08", "2026-11-20", "2026-11-07"]).map((r) => [r.from, r.to])).toEqual([
      ["2026-11-07", "2026-11-09"],
      ["2026-11-20", "2026-11-20"],
    ]);
    expect(groupConsecutive(["2026-11-30", "2026-12-01"])[0]).toMatchObject({ from: "2026-11-30", to: "2026-12-01" });
    expect(groupConsecutive([])).toEqual([]);
  });
});
