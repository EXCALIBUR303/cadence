import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import { CadenceDB } from "@/lib/db/schema";
import { createRepositories, type Repositories } from "@/lib/repositories/create";
import {
  EMPTY_DRAFT,
  STEPS,
  addCustomSubject,
  blockers,
  newExam,
  nextStep,
  prevStep,
  seedKeyOf,
  setYear,
  withSeededSubjects,
  yearsFor,
  type OnboardingDraft,
} from "@/lib/onboarding/draft";
import { DEFAULT_SEMESTER_DAYS, finishOnboarding } from "@/lib/onboarding/finish";
import { buildTodayModel } from "@/lib/today/model";
import { greetingFor, todaySummary } from "@/lib/today/summary";

const NOW = new Date(2026, 10, 16, 12, 0).getTime();
const draft = (p: Partial<OnboardingDraft> = {}): OnboardingDraft => ({ ...EMPTY_DRAFT, ...p });

describe("onboarding draft", () => {
  it("seeds pre-ticked subjects for the chosen programme with cycling colours", () => {
    const d = withSeededSubjects(draft({ field: "engineering", discipline: "cse", year: 2 }));
    expect(d.seedKey).toBe("engineering/cse/2");
    expect(d.subjects.map((s) => s.name)).toContain("Data Structures");
    expect(d.subjects.every((s) => s.checked && !s.custom)).toBe(true);
    expect(d.subjects[0].color).toBe("subject-1");
    expect(new Set(d.subjects.map((s) => s.id)).size).toBe(d.subjects.length);
  });

  it("does not reseed when nothing changed, reseeds (keeping custom subjects) when it did", () => {
    let d = withSeededSubjects(draft({ field: "engineering", discipline: "cse", year: 2 }));
    d = addCustomSubject(d, "  Robotics club project  ");
    const custom = d.subjects.at(-1)!;
    expect(custom).toMatchObject({ name: "Robotics club project", custom: true, checked: true });

    const same = withSeededSubjects(d);
    expect(same).toBe(d);

    const changed = withSeededSubjects({ ...d, discipline: "mechanical" });
    expect(changed.subjects.map((s) => s.name)).toContain("Fluid Mechanics");
    expect(changed.subjects.map((s) => s.name)).not.toContain("Data Structures");
    expect(changed.subjects.at(-1)?.name).toBe("Robotics club project");
  });

  it("drops exams for subjects that disappeared on reseed", () => {
    let d = withSeededSubjects(draft({ field: "engineering", discipline: "cse", year: 2 }));
    d = { ...d, exams: [{ ...newExam(d), date: "2026-11-20" }] };
    expect(d.exams[0].subjectId).toBe(d.subjects[0].id);
    const changed = withSeededSubjects({ ...d, year: 3 });
    expect(changed.exams).toEqual([]);
  });

  it("broad discipline uses the field's common/generic set", () => {
    expect(seedKeyOf({ field: "law", discipline: null, year: 2 })).toBe("law/broad/2");
    const d = withSeededSubjects(draft({ field: "law", year: 2 }));
    expect(d.subjects[0].name).toBe("Core Subject 1");
  });

  it("year picks that year's first semester; year range follows the field (max 5)", () => {
    expect(setYear(draft(), 3)).toMatchObject({ year: 3, semester: 5 });
    expect(yearsFor({ field: "architecture" })).toBe(5);
    expect(yearsFor({ field: "sciences" })).toBe(3);
    expect(yearsFor({ field: null })).toBe(4);
  });

  it("only name, field and ≥1 subject block progress", () => {
    expect(blockers(draft(), "name")).toHaveLength(1);
    expect(blockers(draft({ name: "  " }), "name")).toHaveLength(1);
    expect(blockers(draft({ name: "Sid" }), "name")).toEqual([]);
    expect(blockers(draft(), "field")).toHaveLength(1);
    expect(blockers(draft(), "discipline")).toEqual([]);
    expect(blockers(draft(), "year")).toEqual([]);
    expect(blockers(draft(), "timetable")).toEqual([]);
    const d = withSeededSubjects(draft({ field: "design", year: 1 }));
    expect(blockers(d, "subjects")).toEqual([]);
    const none = { ...d, subjects: d.subjects.map((s) => ({ ...s, checked: false })) };
    expect(blockers(none, "subjects")).toHaveLength(1);
  });

  it("steps go forward and back without running off either end", () => {
    expect(STEPS[0]).toBe("arrival");
    expect(nextStep("name")).toBe("field");
    expect(prevStep("field")).toBe("name");
    expect(prevStep("arrival")).toBe("arrival");
    expect(nextStep("assembly")).toBe("assembly");
  });
});

describe("finishOnboarding", () => {
  let repos: Repositories;
  let n = 0;
  beforeEach(() => {
    repos = createRepositories(new CadenceDB(`onboarding-test-${++n}`));
  });

  const complete = () => {
    let d = withSeededSubjects(draft({ name: " Sid ", field: "architecture", discipline: "architecture", year: 3, semester: 5 }));
    d = { ...d, subjects: d.subjects.map((s, i) => (i === 1 ? { ...s, checked: false } : s)) };
    return d;
  };

  it("persists user, a default-length semester, kept subjects (same ids, in order) and future exams", async () => {
    const d = complete();
    const kept = d.subjects.filter((s) => s.checked);
    const exams = [
      { id: "e1", subjectId: kept[0].id, date: "2026-11-19", time: "14:00" },
      { id: "e2", subjectId: kept[1].id, date: "2026-11-10", time: "09:00" }, // in the past → ignored
      { id: "e3", subjectId: kept[2].id, date: "", time: "09:00" }, // no date → ignored
      { id: "e4", subjectId: d.subjects[1].id, date: "2026-11-25", time: "09:00" }, // unticked subject → ignored
    ];
    const res = await finishOnboarding(repos, { ...d, exams }, { now: NOW, theme: "dark", reducedMotion: false });

    expect(res.user).toMatchObject({ name: "Sid", field: "architecture", year: 3, semester: 5, accent: "terracotta" });
    expect(res.semester).toMatchObject({ label: "Sem 5", startDate: "2026-11-16", weekRotation: "none" });
    const days = (new Date(res.semester.endDate).getTime() - new Date(res.semester.startDate).getTime()) / 86_400_000;
    expect(Math.round(days)).toBe(DEFAULT_SEMESTER_DAYS);

    const stored = await repos.subjects.listBySemester(res.semester.id);
    expect(stored.map((s) => s.id)).toEqual(kept.map((s) => s.id));
    expect(stored.map((s) => s.order)).toEqual(kept.map((_, i) => i));

    expect(res.exams).toHaveLength(1);
    expect(res.exams[0]).toMatchObject({ subjectId: kept[0].id, kind: "final", status: "upcoming" });
    expect(new Date(res.exams[0].startsAt).getHours()).toBe(14);
  });

  it("dedupes subject names and rejects incomplete drafts", async () => {
    const d = complete();
    const dup = addCustomSubject(d, d.subjects[0].name.toUpperCase());
    const res = await finishOnboarding(repos, dup, { now: NOW, theme: "dark", reducedMotion: false });
    expect(res.subjects.length).toBe(d.subjects.filter((s) => s.checked).length);

    await expect(finishOnboarding(repos, draft(), { now: NOW, theme: "dark", reducedMotion: false })).rejects.toThrow(/Name/);
    await expect(finishOnboarding(repos, draft({ name: "x" }), { now: NOW, theme: "dark", reducedMotion: false })).rejects.toThrow(/Field/);
    const noneKept = { ...d, subjects: d.subjects.map((s) => ({ ...s, checked: false })) };
    await expect(finishOnboarding(repos, noneKept, { now: NOW, theme: "dark", reducedMotion: false })).rejects.toThrow(/subject/);
  });

  it("re-running onboarding replaces the previous data instead of mixing semesters", async () => {
    await finishOnboarding(repos, complete(), { now: NOW, theme: "dark", reducedMotion: false });
    const second = withSeededSubjects(draft({ name: "Sid", field: "engineering", discipline: "cse", year: 2, semester: 3 }));
    const res = await finishOnboarding(repos, second, { now: NOW, theme: "light", reducedMotion: true });
    expect((await repos.users.current())?.field).toBe("engineering");
    expect(await repos.semesters.listByUser(res.user.id)).toHaveLength(1);
    expect((await repos.subjects.listBySemester(res.semester.id)).map((s) => s.name)).toContain("Data Structures");
  });
});

describe("Today model (shared by onboarding hand-off and the live page)", () => {
  it("summarises the first day honestly", () => {
    expect(todaySummary({ now: NOW, hasTimetable: false, classesLeft: 0, dueToday: 0 })).toMatch(/Add your timetable/);
    expect(todaySummary({ now: NOW, hasTimetable: true, classesLeft: 2, dueToday: 1, nextExam: { title: "Thermo exam", at: NOW + 3 * 86_400_000 } })).toBe(
      "Two classes left and one submission. Thermo exam in 3 days.",
    );
    expect(todaySummary({ now: NOW, hasTimetable: true, classesLeft: 0, dueToday: 0 })).toBe("No more classes today.");
    expect(todaySummary({ now: NOW, hasTimetable: true, classesLeft: 1, dueToday: 2, nextExam: { title: "X", at: NOW + 3600_000 } })).toBe(
      "One class left and two submissions. X is today.",
    );
    // calendar days, not 24h blocks: tomorrow 08:00 is "tomorrow" even though it's only 20h away
    expect(todaySummary({ now: NOW, hasTimetable: true, classesLeft: 0, dueToday: 0, nextExam: { title: "Y", at: new Date(2026, 10, 17, 8).getTime() } })).toBe(
      "No more classes today. Y tomorrow.",
    );
    expect(todaySummary({ now: NOW, hasTimetable: true, classesLeft: 0, dueToday: 0, nextExam: { title: "Z", at: NOW + 20 * 86_400_000 } })).toBe(
      "No more classes today.",
    );
    expect(greetingFor(9)).toBe("Good morning");
    expect(greetingFor(14)).toBe("Good afternoon");
    expect(greetingFor(21)).toBe("Good evening");
    expect(greetingFor(2)).toBe("Late night");
  });

  it("gives each subject one contextual line", () => {
    const subjects = [
      { id: "a", name: "A", color: "subject-1" as const, glyph: "book" },
      { id: "b", name: "B", color: "subject-2" as const, glyph: "book" },
      { id: "c", name: "C", color: "subject-3" as const, glyph: "book" },
      { id: "d", name: "D", color: "subject-4" as const, glyph: "book" },
    ];
    const m = buildTodayModel({
      now: NOW,
      subjects,
      exams: [{ id: "ea", subjectId: "a", title: "A exam", startsAt: NOW + 3 * 86_400_000, status: "upcoming" }],
      deadlines: [],
      occurrences: [
        { id: "b1", subjectId: "b", start: NOW + 2 * 3600_000, end: NOW + 3 * 3600_000, status: "scheduled" },
        { id: "c1", subjectId: "c", start: NOW - 600_000, end: NOW + 1800_000, status: "scheduled" },
        { id: "d1", subjectId: "d", start: NOW + 3600_000, end: NOW + 7200_000, status: "cancelled" },
      ],
      hasTimetable: true,
    });
    expect(m.subjects.map((s) => s.line)).toEqual(["exam in 3d", "next at 14:00", "in class now", "No materials yet"]);
    expect(m.classes.map((c) => c.id)).toEqual(["c1", "b1"]);
    expect(m.summary).toBe("One class left. A exam in 3 days.");
  });
});
