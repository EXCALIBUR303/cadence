import { describe, expect, it } from "vitest";
import {
  activitySummary,
  consistencySummary,
  deadlineSummary,
  examReadinessSummary,
  semesterSummary,
  subjectProgressSummary,
  unitSummary,
} from "@/lib/analytics/summary";
import type { Consistency, DayActivity, DayFocus, DeadlineLoad, ExamReadiness, SubjectProgress } from "@/lib/analytics";

const d = (date: string) => new Date(`${date}T00:00:00`).getTime();
const tally = (revised: number, total: number, inProgress = 0) => ({ revised, inProgress, total });
const subject = (name: string, revised: number, total: number, units: Array<[number, number]> = []): SubjectProgress => ({
  subjectId: name,
  name,
  color: "subject-1",
  tally: tally(revised, total),
  units: units.map(([r, t], i) => ({ groupId: `${name}-${i}`, name: `Unit ${i + 1}`, tally: tally(r, t) })),
  unsorted: tally(0, 0),
});

describe("semesterSummary", () => {
  it("says the week, the time passed and the reading revised", () => {
    expect(semesterSummary({ elapsed: 0.23, daysLeft: 100, week: 5, weeks: 19, phase: "running" }, tally(6, 17))).toBe(
      "Week 5 of 19: 23% of the semester has passed and 6 of 17 PDFs revised (35%).",
    );
  });
  it("covers no PDFs, before and after the semester", () => {
    expect(semesterSummary({ elapsed: 0, daysLeft: 120, week: 1, weeks: 17, phase: "before" }, tally(0, 0))).toBe("The semester hasn't started yet; no PDFs added yet.");
    expect(semesterSummary({ elapsed: 1, daysLeft: 0, week: 17, weeks: 17, phase: "over" }, tally(1, 1))).toBe("The semester is over; 1 of 1 PDF revised (100%).");
  });
});

describe("subjectProgressSummary", () => {
  it("names the subject furthest along and the one with nothing revised", () => {
    expect(subjectProgressSummary([subject("Maths", 2, 6), subject("Thermo", 4, 6), subject("DS", 0, 5), subject("Empty", 0, 0)])).toBe(
      "Thermo is furthest along, 4 of 6 PDFs revised; DS has none revised yet.",
    );
  });
  it("names the least when every subject has started", () => {
    expect(subjectProgressSummary([subject("A", 3, 4), subject("B", 1, 4)])).toBe("A is furthest along, 3 of 4 PDFs revised; B is least, 1 of 4 PDFs.");
  });
  it("one subject, or none with PDFs", () => {
    expect(subjectProgressSummary([subject("A", 1, 2)])).toBe("A: 1 of 2 PDFs revised.");
    expect(subjectProgressSummary([subject("A", 0, 0)])).toBe("No subject has PDFs yet.");
  });
});

describe("unitSummary", () => {
  it("counts units fully and partly revised, ignoring units with no PDFs", () => {
    expect(unitSummary([subject("A", 0, 0, [[1, 1], [1, 1], [1, 2], [0, 1], [0, 0]]), subject("B", 0, 0, [[2, 2]])])).toBe("3 of 5 units fully revised, 1 partly.");
    expect(unitSummary([subject("A", 0, 0, [[0, 1]])])).toBe("0 of 1 unit fully revised.");
    expect(unitSummary([subject("A", 0, 0)])).toBe("No unit has PDFs yet.");
  });
});

describe("examReadinessSummary", () => {
  const exam = (title: string, daysLeft: number, coverage: number | null, t = tally(0, 0)): ExamReadiness => ({
    examId: title,
    subjectId: title,
    title,
    startsAt: d("2026-12-01") + daysLeft * 86_400_000,
    daysLeft,
    coverage,
    tally: t,
    units: [],
  });
  it("leads with the soonest exam and how ready it is", () => {
    expect(examReadinessSummary([exam("Maths exam", 9, 0.33, tally(2, 6)), exam("Thermo exam", 3, 4 / 6, tally(4, 6))])).toBe(
      "Next: Thermo exam in 3 days, 67% revised (4 of 6 PDFs). 1 more exam after it.",
    );
  });
  it("today, tomorrow, and a syllabus with no PDFs", () => {
    expect(examReadinessSummary([exam("A", 0, null)])).toBe("Next: A today, with no PDFs in its syllabus yet.");
    expect(examReadinessSummary([exam("A", 1, 1, tally(3, 3)), exam("B", 4, 0), exam("C", 9, 0)])).toBe("Next: A tomorrow, 100% revised (3 of 3 PDFs). 2 more exams after it.");
    expect(examReadinessSummary([])).toBe("No exams ahead.");
  });
});

describe("activitySummary", () => {
  const days: DayActivity[] = [
    { day: d("2026-11-22"), key: "2026-11-22", minutes: 0, sessions: 0 },
    { day: d("2026-11-23"), key: "2026-11-23", minutes: 70, sessions: 2 },
    { day: d("2026-11-25"), key: "2026-11-25", minutes: 81, sessions: 3 },
  ];
  const focus: DayFocus[] = [
    { day: d("2026-11-25"), key: "2026-11-25", blocks: 2, minutes: 50 },
    { day: d("2026-11-01"), key: "2026-11-01", blocks: 9, minutes: 225 }, // outside the window: not counted
  ];
  it("totals the reading, names the busiest day and counts focus blocks in the window", () => {
    expect(activitySummary(days, focus)).toBe("You read 2 h 31 min in the last 3 days, most on Wed 25 Nov (1 h 21 min); 2 focus blocks completed.");
  });
  it("says so when there was no reading", () => {
    expect(activitySummary(days.map((x) => ({ ...x, minutes: 0 })), [])).toBe("No reading in the last 3 days.");
  });
});

describe("consistencySummary", () => {
  it("counts studied days in the window (future days left out) and both streaks", () => {
    const grid = [Array.from({ length: 7 }, (_, i) => ({ day: i, key: String(i), minutes: 0, active: false, future: i > 4 }))];
    const c: Consistency = { activeDays: 3, currentStreak: 1, longestStreak: 2, grid };
    expect(consistencySummary(c)).toBe("You studied on 3 of the last 5 days; current streak 1 day, longest 2 days.");
  });
});

describe("deadlineSummary", () => {
  const load = (due: number[], overdueEarlier = 0, done: number[] = []): DeadlineLoad => ({
    overdueEarlier,
    days: due.map((n, i) => ({ day: d("2026-11-28") + i * 86_400_000, key: String(i), due: n, overdue: 0, done: done[i] ?? 0 })),
  });
  it("counts what is due, the busiest day and what is late", () => {
    expect(deadlineSummary(load([1, 0, 2, 0], 1))).toBe("3 deadlines due in the next 4 days, the most on Mon 30 Nov (2). 1 deadline overdue.");
    expect(deadlineSummary(load([0, 1]))).toBe("1 deadline due in the next 2 days, on Sun 29 Nov.");
  });
  it("nothing pending", () => {
    expect(deadlineSummary(load([0, 0], 0, [1, 0]))).toBe("Nothing left due in the next 2 days (1 done).");
  });
});
