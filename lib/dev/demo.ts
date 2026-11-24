import type { Repositories } from "@/lib/repositories";
import { DELIVERED_KEY } from "@/lib/reminders/delivered";
import { formatClock } from "@/lib/schedule/format";
import { toISODate, DAY, MINUTE } from "@/lib/schedule/time";
import type { SlotKind, Subject } from "@/lib/db/types";
import { buildSeedSubjects, subjectColorAt } from "@/lib/seeds/catalog";
import { buildStudyHistory } from "./demo-history";

/**
 * Dev-only helpers that put believable data into the local database so reminders
 * can be exercised before onboarding (Step 4) exists. Used by /dev/pulse.
 */

export async function ensureDemoBase(repos: Repositories, now: number) {
  const user =
    (await repos.users.current()) ??
    (await repos.users.save({
      name: "Sid",
      field: "engineering",
      discipline: "cse",
      year: 2,
      semester: 3,
      accent: "iris",
      theme: "dark",
      reducedMotion: false,
    }));
  const semester =
    (await repos.semesters.current(user.id)) ??
    (await repos.semesters.create({
      userId: user.id,
      label: "Sem 3",
      startDate: toISODate(new Date(now - 30 * DAY)),
      endDate: toISODate(new Date(now + 60 * DAY)),
      weekRotation: "none",
      firstWeekType: "A",
      holidays: [],
    }));
  let subjects = await repos.subjects.listBySemester(semester.id);
  if (subjects.length === 0) {
    subjects = await repos.subjects.bulkCreate(semester.id, buildSeedSubjects("engineering", "cse", 2));
  }
  return { user, semester, subjects };
}

/** A one-off weekly slot whose next occurrence starts `minutes` from `now` (minute precision). */
export async function addClassIn(repos: Repositories, now: number, minutes: number, subjectIndex = 0) {
  const { semester, subjects } = await ensureDemoBase(repos, now);
  const start = new Date(now + minutes * MINUTE);
  // Slots can't cross midnight (end must be after start on the same day), so clamp late-night demos.
  const endMs = Math.min(start.getTime() + 60 * MINUTE, new Date(start).setHours(23, 59, 0, 0));
  const subject = subjects[subjectIndex % subjects.length];
  return repos.slots.create({
    semesterId: semester.id,
    subjectId: subject.id,
    dayOfWeek: start.getDay(),
    start: formatClock(start.getTime()),
    end: formatClock(endMs),
    kind: "lecture",
    weekFilter: "all",
    room: "204",
  });
}

export async function addDeadlineIn(repos: Repositories, now: number, minutes: number, title = "HW3") {
  const { subjects } = await ensureDemoBase(repos, now);
  return repos.deadlines.create({
    subjectId: subjects[0].id,
    title,
    kind: "assignment",
    dueAt: now + minutes * MINUTE,
  });
}

export async function addExamIn(repos: Repositories, now: number, minutes: number) {
  const { subjects } = await ensureDemoBase(repos, now);
  return repos.exams.create({
    subjectId: subjects[0].id,
    title: `${subjects[0].name} midsem`,
    kind: "midterm",
    startsAt: now + minutes * MINUTE,
    durationMin: 120,
    venue: "Hall B",
  });
}

export async function addAlarmIn(repos: Repositories, now: number, minutes: number) {
  await ensureDemoBase(repos, now);
  return repos.reminders.createCustom("Leave for the library", now + minutes * MINUTE);
}

export async function clearAll(repos: Repositories) {
  await repos.wipe();
  try {
    localStorage.removeItem(DELIVERED_KEY);
  } catch {
    /* ignore */
  }
}

// ---------------------------------------------------------------------------------
// Today demo: realistic data for the dashboard, at a fixed "app time" of 12:00 today.
// ---------------------------------------------------------------------------------

export interface TodayDemoOptions {
  /** how many subjects (1–8) */
  subjects: number;
  /** how many of the 3 sample exams (3 d, 9 d, 40 d away) */
  exams: number;
  /** timetable slots across the week + today's classes */
  timetable: boolean;
  /** units + PDFs (no files) with some revised, and a study session to resume */
  materials: boolean;
  /** HW3 today 18:00, one overdue, and two later ones */
  deadlines: boolean;
  /** days of study sessions and focus blocks before today (needs `materials`); 0 or absent for none */
  history?: number;
}

const DEMO_SUBJECTS = [
  ["Thermodynamics", "flask"],
  ["Data Structures", "network"],
  ["Signals & Systems", "chart"],
  ["Engineering Maths", "calculator"],
  ["Environmental Sci", "leaf"],
  ["Digital Logic", "cpu"],
  ["Object-Oriented Programming", "code"],
  ["Databases", "database"],
] as const;

/** App time (epoch ms) for 12:00 today — what the demo is seeded around. */
export function noonToday(real: number): number {
  const d = new Date(real);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate(), 12, 0).getTime();
}

export async function seedTodayDemo(repos: Repositories, noon: number, o: TodayDemoOptions) {
  await clearAll(repos);
  const base = new Date(noon);
  const at = (dayOffset: number, h: number, m = 0) =>
    new Date(base.getFullYear(), base.getMonth(), base.getDate() + dayOffset, h, m).getTime();

  const user = await repos.users.save({
    name: "Sid",
    field: "engineering",
    discipline: "cse",
    year: 2,
    semester: 3,
    accent: "iris",
    theme: "dark",
    reducedMotion: false,
  });
  const semester = await repos.semesters.create({
    userId: user.id,
    label: "Sem 3",
    startDate: toISODate(new Date(at(-30, 12))),
    endDate: toISODate(new Date(at(100, 12))),
    weekRotation: "none",
    firstWeekType: "A",
    holidays: [],
  });
  const count = Math.max(1, Math.min(8, o.subjects));
  const subjects: Subject[] = [];
  for (let i = 0; i < count; i++) {
    subjects.push(
      await repos.subjects.create({
        semesterId: semester.id,
        name: DEMO_SUBJECTS[i][0],
        glyph: DEMO_SUBJECTS[i][1],
        color: subjectColorAt(i),
      }),
    );
  }
  const sub = (i: number) => subjects[i % subjects.length];

  if (o.timetable) {
    // today (Monday-style): DSA 08:00, Maths 10:00, Signals lab 12:14 (14 min away), Thermo tutorial 16:00
    const today = base.getDay();
    const week: Array<[number, string, string, number, SlotKind]> = [
      [today, "08:00", "09:30", 1, "lecture"],
      [today, "10:00", "11:30", 3, "lecture"],
      [today, "12:14", "14:00", 2, "lab"],
      [today, "16:00", "17:00", 0, "lecture"],
      [(today + 1) % 7, "09:00", "10:30", 0, "lecture"],
      [(today + 1) % 7, "14:00", "16:00", 1, "lab"],
      [(today + 2) % 7, "10:00", "11:30", 2, "lecture"],
      [(today + 3) % 7, "08:00", "09:30", 3, "lecture"],
      [(today + 3) % 7, "11:00", "12:30", 0, "lecture"],
      [(today + 4) % 7, "13:00", "15:00", 1, "lab"],
    ];
    for (const [dow, start, end, i, kind] of week) {
      await repos.slots.create({
        semesterId: semester.id,
        subjectId: sub(i).id,
        dayOfWeek: dow,
        start,
        end,
        kind,
        weekFilter: "all",
        room: "204",
      });
    }
  }

  // exams: 3 d, 9 d, 40 d away
  const examPlan: Array<[number, number, number]> = [
    [at(3, 17), 0, 6],
    [at(9, 10), 3, 6],
    [at(40, 14), 1, 5],
  ];
  const wanted = Math.max(0, Math.min(3, o.exams));
  const createdExams: Array<{ id: string; subjectIndex: number; units: number }> = [];
  for (const [when, i, units] of examPlan.slice(0, wanted)) {
    const e = await repos.exams.create({
      subjectId: sub(i).id,
      title: `${sub(i).name} exam`,
      kind: "midterm",
      startsAt: when,
      durationMin: 120,
      venue: "Hall B",
    });
    createdExams.push({ id: e.id, subjectIndex: i, units });
  }

  if (o.materials) {
    const revisedBy = [4, 2, 0];
    for (const [n, e] of createdExams.entries()) {
      const subject = sub(e.subjectIndex);
      const groups = [];
      for (let u = 1; u <= e.units; u++) {
        const g = await repos.materialGroups.create({ subjectId: subject.id, name: `Unit ${u}` });
        groups.push(g);
        const m = await repos.materials.create({
          subjectId: subject.id,
          groupId: g.id,
          title: `Unit ${u}.pdf`,
          kind: "pdf",
          pageCount: 48,
          sizeBytes: 1,
        });
        if (u <= revisedBy[n]) await repos.materials.setRevision(m.id, "revised");
        if (n === 0 && u === 4) {
          await repos.materials.setLastPage(m.id, 37);
          const session = await repos.studySessions.start(m.id);
          await repos.studySessions.end(session.id, [36, 37]);
        }
      }
      await repos.exams.update(e.id, { syllabusGroupIds: groups.map((g) => g.id) });
    }
  }

  if (o.materials && o.history && o.history > 0) {
    const materialIds: string[] = [];
    for (const s of subjects) for (const m of await repos.materials.listBySubject(s.id)) materialIds.push(m.id);
    const { sessions, focus } = buildStudyHistory({ noon, days: o.history, materialIds });
    await repos.studySessions.addMany(sessions);
    await repos.focusLog.addMany(focus);
  }

  if (o.deadlines) {
    await repos.deadlines.create({ subjectId: sub(2).id, title: "HW3", kind: "assignment", dueAt: at(0, 18) });
    await repos.deadlines.create({ subjectId: sub(3).id, title: "Reading quiz", kind: "other", dueAt: at(0, 9) }); // overdue at noon
    await repos.deadlines.create({ subjectId: sub(1).id, title: "Lab record", kind: "lab_record", dueAt: at(4, 17) });
    await repos.deadlines.create({ subjectId: sub(3).id, title: "Assignment 2", kind: "assignment", dueAt: at(8, 23) });
  }

  return { user, semester, subjects };
}

/**
 * Study Mode demo: a 100-page PDF in the first subject (+ an exam in 3 days for the
 * exam chip). Returns the ids so the caller can open it. The thumbnail is rendered by
 * the caller (pdf.js is client-only).
 */
export async function seedStudyDemo(repos: Repositories, now: number, pdf: Uint8Array) {
  const { subjects } = await ensureDemoBase(repos, now);
  const subject = subjects[0];
  const groups = await repos.materialGroups.listBySubject(subject.id);
  const blob = new Blob([pdf as BlobPart], { type: "application/pdf" });
  const material = await repos.materials.create(
    { subjectId: subject.id, groupId: groups[0]?.id, title: "Unit 4 \u2014 Entropy (100 pages)", kind: "pdf", pageCount: 100, sizeBytes: blob.size },
    blob,
  );
  const exams = await repos.exams.listAll();
  if (!exams.some((e) => e.subjectId === subject.id && e.startsAt > now)) {
    await repos.exams.create({
      subjectId: subject.id,
      title: `${subject.name} midsem`,
      kind: "midterm",
      startsAt: now + 3 * DAY,
      durationMin: 120,
      venue: "Hall B",
    });
  }
  return { subjectId: subject.id, materialId: material.id };
}
