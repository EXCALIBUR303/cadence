"use client";

import { addDays, format, startOfDay, startOfWeek } from "date-fns";
import { useMemo } from "react";
import { useLiveQuery } from "@/lib/repositories/react";
import { expandOccurrences } from "@/lib/schedule/recurrence";
import { DEMO_SUBJECTS, DEMO_WEEK, demoExams, demoToday } from "@/lib/welcome/demo";
import type { DeskDay } from "../desk/use-desk-day";

export type DeskWeekDay = { key: string; label: string; classes: { id: string; title: string; time: string }[]; today: boolean };
export type DeskData = {
  /** true: the visitor's own semester. false: the labelled sample */
  real: boolean;
  day: DeskDay;
  /** Monday to Friday, plus a weekend day only when it has classes */
  week: DeskWeekDay[];
  /** the next three exams, soonest first */
  exams: { id: string; title: string; days: number }[];
  /** the soonest pending deadline that is still ahead */
  deadline?: { title: string; at: number };
  /** up to three subject names, for the book spines */
  subjects: string[];
};

const DAY = 86_400_000;
const daysUntil = (now: number, at: number) => Math.max(0, Math.round((startOfDay(at).getTime() - startOfDay(now).getTime()) / DAY));

/**
 * Everything the square desk writes: today (as the Desk concept), this week, the next exams, the
 * next deadline and three subject names. A browser with a semester gets its own (read live from
 * the local database; nothing leaves the device); everyone else gets the labelled sample the other
 * landings use. Until the database answers it is the sample, and the page is labelled as such.
 */
export function useDeskData(now: number): DeskData | null {
  const bundle = useLiveQuery(
    async (r) => {
      const user = await r.users.current();
      const semester = user ? await r.semesters.current(user.id) : undefined;
      if (!user || !semester) return { semester: undefined } as const;
      const [subjects, slots, exams, deadlines] = await Promise.all([
        r.subjects.listBySemester(semester.id, { includeArchived: true }),
        r.slots.listBySemester(semester.id),
        r.exams.listAll(),
        r.deadlines.listPending(),
      ]);
      const exceptions = await r.slotExceptions.listForSlots(slots.map((s) => s.id));
      return { semester, subjects, slots, exams, exceptions, deadlines } as const;
    },
    [],
    { cacheKey: "desk-gate-bundle" },
  );

  return useMemo<DeskData | null>(() => {
    if (!now) return null;
    const today = startOfDay(now).getTime();
    const monday = startOfWeek(now, { weekStartsOn: 1 }).getTime();

    if (bundle && bundle.semester) {
      const names = new Map(bundle.subjects.map((s) => [s.id, s.name]));
      const occ = expandOccurrences({ slots: bundle.slots, exceptions: bundle.exceptions, semester: bundle.semester, from: monday, to: addDays(new Date(monday), 7), includeCancelled: false })
        .filter((o) => o.status !== "cancelled")
        .sort((a, b) => a.start - b.start);
      const title = (id: string) => names.get(id) ?? "Class";
      const todays = occ.filter((o) => o.start >= today && o.start < today + DAY);
      const upcoming = occ.find((o) => o.end > now && o.start >= today && o.start < today + DAY);
      const exams = bundle.exams.filter((e) => e.status === "upcoming" && e.startsAt > now).sort((a, b) => a.startsAt - b.startsAt);
      const week: DeskWeekDay[] = [];
      for (let i = 0; i < 7; i++) {
        const start = addDays(new Date(monday), i).getTime();
        const classes = occ.filter((o) => o.start >= start && o.start < start + DAY).map((o) => ({ id: o.id, title: title(o.subjectId), time: format(o.start, "HH:mm") }));
        if (i < 5 || classes.length) week.push({ key: String(i), label: format(start, "EEE"), classes, today: start === today });
      }
      const deadline = bundle.deadlines.find((d) => d.dueAt >= now);
      return {
        real: true,
        day: {
          real: true,
          classes: todays.map((o) => ({ id: o.id, title: title(o.subjectId), start: o.start })),
          next: upcoming ? { id: upcoming.id, title: title(upcoming.subjectId), start: upcoming.start } : undefined,
          exam: exams[0] ? { title: exams[0].title, at: exams[0].startsAt } : undefined,
        },
        week,
        exams: exams.slice(0, 3).map((e) => ({ id: e.id, title: e.title, days: daysUntil(now, e.startsAt) })),
        deadline: deadline ? { title: deadline.title, at: deadline.dueAt } : undefined,
        subjects: bundle.subjects.filter((s) => !s.archived).slice(0, 3).map((s) => s.name),
      };
    }

    // the labelled sample
    const demo = demoToday(now);
    const classes = demo.classes.map((c) => ({ id: c.id, title: c.title, start: c.start }));
    const exams = demoExams(now);
    const hhmm = (h: number) => `${String(Math.floor(h)).padStart(2, "0")}:${h % 1 ? "30" : "00"}`;
    const week: DeskWeekDay[] = [0, 1, 2, 3, 4].map((d) => ({
      key: String(d),
      label: format(addDays(new Date(monday), d), "EEE"),
      classes: DEMO_WEEK.filter((b) => b.day === d).map((b) => ({ id: b.id, title: b.subject.name, time: hhmm(b.start) })),
      today: addDays(new Date(monday), d).getTime() === today,
    }));
    return {
      real: false,
      day: { real: false, classes, next: classes.find((c, i) => demo.classes[i].end > now), exam: { title: exams[0].title, at: exams[0].at } },
      week,
      exams: exams.map((e) => ({ id: e.id, title: e.title, days: daysUntil(now, e.at) })),
      deadline: { title: demo.pins[0].title, at: demo.pins[0].at },
      subjects: DEMO_SUBJECTS.slice(0, 3).map((s) => s.name),
    };
  }, [bundle, now]);
}
