import { describe, expect, it } from "vitest";
import {
  consistency,
  deadlineLoad,
  examReadiness,
  focusBlocks,
  ratio,
  revisionProgress,
  semesterProgress,
  sessionMs,
  weeklyActivity,
} from "@/lib/analytics";

const at = (d: number, h = 12, m = 0) => new Date(2026, 10, d, h, m).getTime(); // 2026-11-<d>, local
const NOW = at(24, 15); // Tuesday 24 Nov 2026, 15:00
const MIN = 60_000;
const session = (id: string, start: number, minutes: number | null) => ({ id, startedAt: start, endedAt: minutes === null ? undefined : start + minutes * MIN });

describe("semesterProgress", () => {
  const sem = { startDate: "2026-11-02", endDate: "2026-12-20" }; // 49 days, 7 weeks
  it("counts elapsed, days left, the week and the length", () => {
    const p = semesterProgress(sem, NOW);
    expect(p.weeks).toBe(7);
    expect(p.week).toBe(4); // 22 days in: day 23 of the semester, week 4
    expect(p.daysLeft).toBe(26);
    expect(p.elapsed).toBeCloseTo(22 / 49, 5);
    expect(p.phase).toBe("running");
  });
  it("is 0 before it starts and 1 after it ends, and never leaves its weeks", () => {
    expect(semesterProgress(sem, at(1)).elapsed).toBe(0);
    expect(semesterProgress(sem, at(1)).phase).toBe("before");
    expect(semesterProgress(sem, at(1)).week).toBe(1);
    const over = semesterProgress(sem, new Date(2027, 0, 5).getTime());
    expect(over).toMatchObject({ elapsed: 1, daysLeft: 0, week: 7, phase: "over" });
  });
  it("counts the first and last day as part of the semester", () => {
    expect(semesterProgress({ startDate: "2026-11-24", endDate: "2026-11-24" }, NOW)).toMatchObject({ weeks: 1, daysLeft: 0, phase: "running" });
  });
});

describe("revisionProgress", () => {
  const subjects = [
    { id: "s1", name: "Thermo", color: "subject-1" as const },
    { id: "s2", name: "Maths", color: "subject-2" as const },
  ];
  const groups = [
    { id: "g2", subjectId: "s1", name: "Unit 2", order: 2 },
    { id: "g1", subjectId: "s1", name: "Unit 1", order: 1 },
  ];
  const mat = (id: string, subjectId: string, groupId: string | undefined, revisionState: "none" | "in_progress" | "revised", kind: "pdf" | "link" | "note" = "pdf") => ({ id, subjectId, groupId, kind, revisionState });
  const materials = [mat("a", "s1", "g1", "revised"), mat("b", "s1", "g1", "in_progress"), mat("c", "s1", "g2", "none"), mat("d", "s1", undefined, "revised"), mat("e", "s1", "g1", "revised", "link"), mat("f", "s2", undefined, "none")];

  it("tallies per subject, per unit in unit order, and overall, counting PDFs only", () => {
    const r = revisionProgress(subjects, groups, materials);
    const s1 = r.subjects[0];
    expect(s1.tally).toEqual({ revised: 2, inProgress: 1, total: 4 });
    expect(s1.units.map((u) => [u.name, u.tally.revised, u.tally.total])).toEqual([["Unit 1", 1, 2], ["Unit 2", 0, 1]]);
    expect(s1.unsorted).toEqual({ revised: 1, inProgress: 0, total: 1 });
    expect(r.subjects[1].tally).toEqual({ revised: 0, inProgress: 0, total: 1 });
    expect(r.overall).toEqual({ revised: 2, inProgress: 1, total: 5 });
  });
  it("has no ratio for nothing to revise, never a 0%", () => {
    expect(ratio({ revised: 0, inProgress: 0, total: 0 })).toBeNull();
    expect(ratio({ revised: 1, inProgress: 0, total: 4 })).toBe(0.25);
    expect(revisionProgress(subjects, [], []).overall.total).toBe(0);
  });
});

describe("weeklyActivity", () => {
  it("sums minutes per local day for the last N days, oldest first, ending today", () => {
    const sessions = [session("a", at(24, 9), 30), session("b", at(24, 13), 15), session("c", at(23, 20), 60), session("d", at(18, 10), 45)];
    const w = weeklyActivity(sessions, NOW, 7);
    expect(w).toHaveLength(7);
    expect(w[6].key).toBe("2026-11-24");
    expect(w[0].key).toBe("2026-11-18");
    expect(w.map((d) => d.minutes)).toEqual([45, 0, 0, 0, 0, 60, 45]);
    expect(w[6].sessions).toBe(2);
  });
  it("caps a session at 4 hours", () => {
    expect(sessionMs(session("x", at(24, 1), 600), NOW)).toBe(4 * 3_600_000);
    expect(weeklyActivity([session("x", at(24, 1), 600)], NOW, 1)[0].minutes).toBe(240);
  });
  it("counts an unfinished session only if it is the live one", () => {
    const open = session("live", at(24, 14), null);
    expect(weeklyActivity([open], NOW, 1)[0].minutes).toBe(0);
    expect(weeklyActivity([open], NOW, 1, "live")[0].minutes).toBe(60);
    expect(weeklyActivity([session("old", at(20, 14), null)], NOW, 7, "live").every((d) => d.minutes === 0)).toBe(true);
  });
  it("ignores sessions outside the window and groups a session by the day it began", () => {
    const w = weeklyActivity([session("late", at(23, 23, 30), 90), session("old", at(1), 30)], NOW, 3);
    expect(w.map((d) => d.minutes)).toEqual([0, 90, 0]);
  });
  it("is an empty series for no days", () => {
    expect(weeklyActivity([], NOW, 0)).toEqual([]);
  });
});

describe("focusBlocks", () => {
  it("counts completed blocks per day and adds every block's minutes, stopped ones included", () => {
    const log = [
      { startedAt: at(24, 9), minutes: 25, completed: true },
      { startedAt: at(24, 11), minutes: 25, completed: true },
      { startedAt: at(24, 14), minutes: 9, completed: false },
      { startedAt: at(22, 9), minutes: 25, completed: true },
    ];
    const f = focusBlocks(log, NOW, 3);
    expect(f.map((d) => d.blocks)).toEqual([1, 0, 2]); // the 22nd, the 23rd, today
    expect(f[2]).toMatchObject({ blocks: 2, minutes: 59 });
    expect(f[1]).toMatchObject({ blocks: 0, minutes: 0 });
  });
});

describe("consistency", () => {
  const days = (list: Array<[number, number]>) => list.map(([d, m], i) => session(`s${i}`, at(d, 10), m));

  it("counts a day from 10 minutes, and sums a day's sessions", () => {
    const c = consistency([...days([[24, 6]]), session("t2", at(24, 18), 5), ...days([[23, 9]])], NOW, 2);
    expect(c.activeDays).toBe(1); // the 24th: 6 + 5 = 11 min; the 23rd: 9 min is not enough
  });
  it("current streak runs up to today, or up to yesterday while today is still empty", () => {
    const run = days([[22, 30], [23, 30], [24, 30]]);
    expect(consistency(run, NOW, 4).currentStreak).toBe(3);
    expect(consistency(days([[22, 30], [23, 30]]), NOW, 4).currentStreak).toBe(2); // today not studied yet: not a break
    expect(consistency(days([[21, 30], [23, 30]]), NOW, 4).currentStreak).toBe(1);
    expect(consistency(days([[20, 30]]), NOW, 4).currentStreak).toBe(0);
  });
  it("finds the longest run anywhere in the history", () => {
    const c = consistency(days([[2, 20], [3, 20], [4, 20], [5, 20], [9, 20], [10, 20], [23, 20]]), NOW, 2);
    expect(c.longestStreak).toBe(4);
  });
  it("lays the grid out in Monday-first weeks ending with this one, and marks the days still to come", () => {
    const c = consistency([], NOW, 3);
    expect(c.grid).toHaveLength(3);
    expect(c.grid.every((w) => w.length === 7)).toBe(true);
    const last = c.grid[2];
    expect(last[0].key).toBe("2026-11-23"); // Monday
    expect(last[1].key).toBe("2026-11-24"); // today, Tuesday
    expect(last[1].future).toBe(false);
    expect(last[2].future).toBe(true);
    expect(c.grid[0][0].key).toBe("2026-11-09");
    expect(c.activeDays).toBe(0);
    expect(c.currentStreak).toBe(0);
  });
});

describe("examReadiness", () => {
  const groups = [
    { id: "g1", subjectId: "s1", name: "Unit 1", order: 1 },
    { id: "g2", subjectId: "s1", name: "Unit 2", order: 2 },
  ];
  const m = (id: string, groupId: string, revisionState: "none" | "in_progress" | "revised") => ({ id, subjectId: "s1", groupId, revisionState });
  const materials = [m("a", "g1", "revised"), m("b", "g1", "revised"), m("c", "g2", "none"), m("d", "g2", "in_progress")];
  const exam = (over: Partial<{ id: string; startsAt: number; status: "upcoming" | "done"; syllabusGroupIds: string[] }> = {}) => ({ id: "e1", subjectId: "s1", title: "Midsem", startsAt: at(27, 9), status: "upcoming" as const, syllabusGroupIds: [] as string[], ...over });

  it("covers the whole subject while no units are chosen", () => {
    const [r] = examReadiness([exam()], groups, materials, NOW);
    expect(r.tally).toEqual({ revised: 2, inProgress: 1, total: 4 });
    expect(r.coverage).toBe(0.5);
    expect(r.daysLeft).toBe(3);
    expect(r.units.map((u) => u.name)).toEqual(["Unit 1", "Unit 2"]);
  });
  it("covers only the chosen units, the way Today does", () => {
    const [r] = examReadiness([exam({ syllabusGroupIds: ["g1"] })], groups, materials, NOW);
    expect(r.tally.total).toBe(2);
    expect(r.coverage).toBe(1);
    expect(r.units.map((u) => u.name)).toEqual(["Unit 1"]);
  });
  it("lists upcoming exams only, soonest first, and has no coverage for an empty syllabus", () => {
    const rows = examReadiness([exam({ id: "late", startsAt: at(30) }), exam({ id: "past", startsAt: at(20) }), exam({ id: "done", status: "done" }), exam({ id: "soon", startsAt: at(26) })], groups, materials, NOW);
    expect(rows.map((r) => r.examId)).toEqual(["soon", "late"]);
    expect(examReadiness([exam()], groups, [], NOW)[0].coverage).toBeNull();
  });
});

describe("deadlineLoad", () => {
  const d = (dueAt: number, done = false) => ({ dueAt, done });
  it("buckets pending, overdue and finished deadlines over the next N days, today first", () => {
    const load = deadlineLoad([d(at(24, 18)), d(at(24, 9)), d(at(24, 9), true), d(at(26, 12)), d(at(26, 13)), d(at(28)), d(at(20)), d(at(21), true)], NOW, 4);
    expect(load.days.map((x) => x.key)).toEqual(["2026-11-24", "2026-11-25", "2026-11-26", "2026-11-27"]);
    expect(load.days[0]).toMatchObject({ due: 1, overdue: 1, done: 1 });
    expect(load.days[2]).toMatchObject({ due: 2, overdue: 0, done: 0 });
    expect(load.overdueEarlier).toBe(1); // the 20th, still pending; the finished one on the 21st is not late
  });
  it("is empty for no deadlines", () => {
    const load = deadlineLoad([], NOW, 14);
    expect(load.days).toHaveLength(14);
    expect(load.days.every((x) => x.due + x.overdue + x.done === 0)).toBe(true);
    expect(load.overdueEarlier).toBe(0);
  });
});

import { studyTotalMs } from "@/lib/analytics";
import { bySoonestExam, studyTimeLabel } from "@/lib/progress/load";

describe("the Progress page's own numbers", () => {
  const H = 3_600_000;
  const T = 1_700_000_000_000;
  it("sums study time since a date with the same caps as the charts", () => {
    const sessions = [
      { id: "a", startedAt: T - 5 * H, endedAt: T - 4 * H }, // 1 h
      { id: "b", startedAt: T - 30 * H, endedAt: T - 20 * H }, // 10 h, capped at 4
      { id: "c", startedAt: T - 3 * H }, // abandoned: nothing
      { id: "d", startedAt: T - 100 * H, endedAt: T - 99 * H }, // before the window
    ];
    expect(studyTotalMs(sessions, T - 48 * H, T)).toBe(5 * H);
    expect(studyTotalMs(sessions, T - 48 * H, T, "c")).toBe(8 * H);
    expect(studyTotalMs([], 0, T)).toBe(0);
  });
  it("orders subjects by the nearest upcoming exam, then those with none by name", () => {
    const subs = [{ id: "z", name: "Zoology" }, { id: "a", name: "Algebra" }, { id: "m", name: "Maths" }, { id: "p", name: "Physics" }];
    const exams = [
      { subjectId: "m", startsAt: T + 5 * H, status: "upcoming" as const },
      { subjectId: "p", startsAt: T + 2 * H, status: "upcoming" as const },
      { subjectId: "z", startsAt: T - 2 * H, status: "upcoming" as const }, // already past
      { subjectId: "a", startsAt: T + 1 * H, status: "done" as never },
    ];
    expect(bySoonestExam(subs, exams, T).map((s) => s.id)).toEqual(["p", "m", "a", "z"]);
  });
  it("labels study time in minutes under an hour and hours (one decimal) after", () => {
    expect(studyTimeLabel(45 * 60_000)).toEqual({ value: 45, unit: "min" });
    expect(studyTimeLabel(150 * 60_000)).toEqual({ value: 2.5, unit: "h" });
  });
});
