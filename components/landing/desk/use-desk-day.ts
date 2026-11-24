"use client";

import { addDays, startOfDay } from "date-fns";
import { useMemo } from "react";
import { useLiveQuery } from "@/lib/repositories/react";
import { expandOccurrences } from "@/lib/schedule/recurrence";
import { demoExams, demoToday } from "@/lib/welcome/demo";

export type DeskClass = { id: string; title: string; start: number };
export type DeskDay = {
  /** true: the visitor's own semester. false: the labelled sample */
  real: boolean;
  /** today's classes, in order (at most 4 shown on the page) */
  classes: DeskClass[];
  next?: DeskClass;
  exam?: { title: string; at: number };
};

/**
 * What the Desk's notebook writes about today. A browser with a semester gets its own next class
 * and nearest exam (read live from the local database, nothing leaves the device); everyone else
 * gets the same labelled sample the other landings use. Until the database has answered it is the
 * sample, which is fine: the page is written on screen only after the first second or two.
 */
export function useDeskDay(now: number): DeskDay | null {
  const bundle = useLiveQuery(
    async (r) => {
      const user = await r.users.current();
      const semester = user ? await r.semesters.current(user.id) : undefined;
      if (!user || !semester) return { semester: undefined } as const;
      const [subjects, slots, exams] = await Promise.all([r.subjects.listBySemester(semester.id, { includeArchived: true }), r.slots.listBySemester(semester.id), r.exams.listAll()]);
      const exceptions = await r.slotExceptions.listForSlots(slots.map((s) => s.id));
      return { semester, subjects, slots, exams, exceptions } as const;
    },
    [],
    { cacheKey: "desk-bundle" },
  );

  const dayStart = now ? startOfDay(now).getTime() : 0;
  return useMemo<DeskDay | null>(() => {
    if (!now) return null;
    if (bundle && bundle.semester) {
      const names = new Map(bundle.subjects.map((s) => [s.id, s.name]));
      const all = expandOccurrences({ slots: bundle.slots, exceptions: bundle.exceptions, semester: bundle.semester, from: dayStart, to: addDays(new Date(dayStart), 1), includeCancelled: false });
      const classes = all
        .filter((o) => o.status !== "cancelled")
        .sort((a, b) => a.start - b.start)
        .map((o) => ({ id: o.id, title: names.get(o.subjectId) ?? "Class", start: o.start }));
      const exam = bundle.exams.filter((e) => e.status === "upcoming" && e.startsAt > now).sort((a, b) => a.startsAt - b.startsAt)[0];
      const upcoming = all.filter((o) => o.status !== "cancelled" && o.end > now).sort((a, b) => a.start - b.start)[0];
      return {
        real: true,
        classes,
        next: upcoming ? { id: upcoming.id, title: names.get(upcoming.subjectId) ?? "Class", start: upcoming.start } : undefined,
        exam: exam ? { title: exam.title, at: exam.startsAt } : undefined,
      };
    }
    const demo = demoToday(now);
    const classes = demo.classes.map((c) => ({ id: c.id, title: c.title, start: c.start }));
    const e = demoExams(now)[0];
    return { real: false, classes, next: classes.find((c) => demo.classes.find((d) => d.id === c.id)!.end > now), exam: { title: e.title, at: e.at } };
  }, [bundle, now, dayStart]);
}
