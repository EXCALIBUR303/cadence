import { describe, expect, it } from "vitest";
import { buildMonth, isCurrentWeek, monthDays, parseScheduleView, periodLabel, scheduleQuery, stepAnchor, weekStart } from "@/lib/schedule/calendar";
import type { SubjectColor } from "@/lib/db/types";
import type { Occurrence } from "@/lib/schedule/recurrence";

const NOW = new Date(2026, 10, 25, 12, 0).getTime(); // Wed 25 Nov 2026
const d = (y: number, m: number, day: number, h = 0) => new Date(y, m - 1, day, h).getTime();
const get = (q: Record<string, string>) => (k: string) => q[k] ?? null;

describe("parseScheduleView", () => {
  it("defaults to the Calendar tab, Week view, today", () => {
    expect(parseScheduleView(get({}), NOW)).toEqual({ tab: "calendar", view: "week", anchor: d(2026, 11, 25), dated: false });
  });
  it("reads tab, view and date, and ignores anything else", () => {
    expect(parseScheduleView(get({ tab: "exams" }), NOW).tab).toBe("exams");
    expect(parseScheduleView(get({ tab: "nonsense", view: "year" }), NOW)).toMatchObject({ tab: "calendar", view: "week" });
    expect(parseScheduleView(get({ view: "month", date: "2026-12-02" }), NOW)).toEqual({ tab: "calendar", view: "month", anchor: d(2026, 12, 2), dated: true });
    expect(parseScheduleView(get({ date: "2026-11-25" }), NOW).dated).toBe(false); // today
    expect(parseScheduleView(get({ date: "2026-02-31" }), NOW).dated).toBe(false);
  });
});

describe("scheduleQuery", () => {
  it("leaves defaults out", () => {
    expect(scheduleQuery({ tab: "calendar", view: "week" }, NOW)).toBe("");
    expect(scheduleQuery({ tab: "exams", view: "week" }, NOW)).toBe("?tab=exams");
    expect(scheduleQuery({ tab: "calendar", view: "month" }, NOW)).toBe("?view=month");
    expect(scheduleQuery({ tab: "calendar", view: "week", date: d(2026, 12, 2) }, NOW)).toBe("?date=2026-12-02");
    expect(scheduleQuery({ tab: "calendar", view: "week", date: d(2026, 11, 25) }, NOW)).toBe("");
    expect(scheduleQuery({ tab: "exams", view: "month", date: d(2026, 12, 2) }, NOW)).toBe("?tab=exams");
  });
});

describe("stepping and labels", () => {
  it("steps a week by seven days and a month to its first day", () => {
    expect(stepAnchor(d(2026, 11, 25), "week", 1)).toBe(d(2026, 12, 2));
    expect(stepAnchor(d(2026, 11, 25), "week", -2)).toBe(d(2026, 11, 11));
    expect(stepAnchor(d(2026, 11, 25), "month", 1)).toBe(d(2026, 12, 1));
    expect(stepAnchor(d(2026, 1, 31), "month", 1)).toBe(d(2026, 2, 1));
    expect(stepAnchor(d(2026, 12, 15), "month", 1)).toBe(d(2027, 1, 1));
  });
  it("labels a week and a month", () => {
    expect(periodLabel(d(2026, 11, 25), "week", NOW)).toBe("23 – 29 Nov");
    expect(periodLabel(d(2026, 11, 30), "week", NOW)).toBe("30 Nov – 6 Dec");
    expect(periodLabel(d(2027, 1, 6), "week", NOW)).toBe("4 – 10 Jan 2027");
    expect(periodLabel(d(2026, 11, 25), "month", NOW)).toBe("November 2026");
  });
  it("starts the week on Monday and knows the current week", () => {
    expect(weekStart(d(2026, 11, 29))).toBe(d(2026, 11, 23)); // a Sunday
    expect(isCurrentWeek(d(2026, 11, 23), NOW)).toBe(true);
    expect(isCurrentWeek(d(2026, 11, 30), NOW)).toBe(false);
  });
});

describe("buildMonth", () => {
  const subjects: Array<{ id: string; name: string; color: SubjectColor }> = [{ id: "ds", name: "Data Structures", color: "subject-1" }, { id: "th", name: "Thermodynamics", color: "subject-2" }];
  const occ = (id: string, date: string, h: number, extra: Partial<Occurrence> = {}): Occurrence =>
    ({ id, slotId: id, subjectId: "ds", kind: "lecture", date, start: new Date(`${date}T0${h}:00:00`).getTime(), end: new Date(`${date}T0${h + 1}:00:00`).getTime(), status: "scheduled", ...extra }) as Occurrence;

  it("is six Monday-first weeks that start on or before the 1st", () => {
    const days = monthDays(d(2026, 11, 25));
    expect(days).toHaveLength(42);
    expect(days[0]).toBe(d(2026, 10, 26)); // 1 Nov 2026 is a Sunday, so the grid starts on Mon 26 Oct
    expect(new Date(days[0]).getDay()).toBe(1);
    const { weeks } = buildMonth({ anchor: d(2026, 11, 25), now: NOW, subjects, occurrences: [], exams: [], deadlines: [] });
    expect(weeks).toHaveLength(6);
    expect(weeks.every((w) => w.length === 7)).toBe(true);
    expect(weeks[0][0].inMonth).toBe(false);
    expect(weeks[0][6]).toMatchObject({ n: 1, inMonth: true });
  });

  it("puts classes, exams and deadlines on their days, and marks today", () => {
    const m = buildMonth({
      anchor: NOW,
      now: NOW,
      subjects,
      occurrences: [occ("a", "2026-11-25", 9), occ("b", "2026-11-25", 8), occ("c", "2026-11-26", 9, { status: "cancelled" }), occ("x", "2026-11-27", 9, { status: "moved" })],
      exams: [{ id: "e", title: "Midterm", subjectId: "th", startsAt: d(2026, 11, 30, 10), status: "upcoming" }, { id: "gone", title: "Old", subjectId: "th", startsAt: d(2026, 11, 30, 11), status: "archived" }],
      deadlines: [{ id: "l", title: "Lab 3", subjectId: "ds", dueAt: d(2026, 11, 27, 17), done: false }, { id: "ok", title: "Done one", subjectId: "ds", dueAt: d(2026, 11, 27, 18), done: true }],
    });
    const all = m.weeks.flat();
    const day = (date: string) => all.find((x) => x.date === date)!;
    expect(day("2026-11-25")).toMatchObject({ isToday: true, empty: false });
    expect(day("2026-11-25").classes.map((c) => c.id)).toEqual(["b", "a"]); // by start time
    expect(day("2026-11-26").classes).toEqual([]); // a skipped class is not a dot
    expect(day("2026-11-26").empty).toBe(true);
    expect(day("2026-11-27").classes[0].moved).toBe(true);
    expect(day("2026-11-27").deadlines.map((x) => x.title)).toEqual(["Lab 3"]);
    expect(day("2026-11-30").exams.map((x) => x.title)).toEqual(["Midterm"]);
    expect(day("2026-11-30").exams[0].subject).toBe("Thermodynamics");
  });

  it("words each cell for a screen reader, with holidays", () => {
    const m = buildMonth({ anchor: NOW, now: NOW, subjects, occurrences: [occ("a", "2026-11-25", 9), occ("b", "2026-11-25", 8)], exams: [], deadlines: [{ id: "l", title: "Lab", dueAt: d(2026, 11, 25, 17), done: false }], holidays: ["2026-11-26"] });
    const all = m.weeks.flat();
    expect(all.find((x) => x.date === "2026-11-25")!.label).toBe("Wednesday 25 November: 2 classes, 1 deadline");
    expect(all.find((x) => x.date === "2026-11-26")).toMatchObject({ isHoliday: true, label: "Thursday 26 November: holiday" });
    expect(all.find((x) => x.date === "2026-11-24")!.label).toBe("Tuesday 24 November: nothing scheduled");
  });
});
