"use client";

import { addDays, format, startOfDay } from "date-fns";
import { useMemo } from "react";
import { orbitModules, type OrbitInput, type OrbitModule } from "@/lib/landing/orbit";
import { useLiveQuery } from "@/lib/repositories/react";
import { expandOccurrences } from "@/lib/schedule/recurrence";
import { materialStats } from "@/lib/subjects/stats";
import { studyHref } from "@/lib/routes";

/**
 * The Orbit's five modules for this visitor: their own numbers if this browser has a semester
 * (read live from the local database; nothing leaves the device), one honest sentence about the
 * feature if not. The words come from `orbitModules` (pure, tested).
 */
export function useOrbitModules(now: number): OrbitModule[] {
  const bundle = useLiveQuery(
    async (r) => {
      const user = await r.users.current();
      const semester = user ? await r.semesters.current(user.id) : undefined;
      if (!user || !semester) return { semester: undefined } as const;
      const [subjects, slots, exams] = await Promise.all([r.subjects.listBySemester(semester.id), r.slots.listBySemester(semester.id), r.exams.listAll()]);
      const exceptions = await r.slotExceptions.listForSlots(slots.map((s) => s.id));
      const materials = await Promise.all(subjects.map(async (s) => ({ subject: s, materials: await r.materials.listBySubject(s.id) })));
      const session = await r.studySessions.latest();
      const last = session ? await r.materials.get(session.materialId) : undefined;
      return { semester, subjects, slots, exams, exceptions, materials, last } as const;
    },
    [],
    { cacheKey: "orbit-bundle" },
  );

  return useMemo(() => {
    const returning = !!(now && bundle && bundle.semester);
    if (!returning || !bundle || !bundle.semester) return orbitModules({ returning: false });
    const input: OrbitInput = { returning: true };
    if (bundle.last) input.study = { title: bundle.last.title, page: Math.max(1, bundle.last.lastPage), href: studyHref(bundle.last.subjectId, bundle.last.id) };
    const withDocs = bundle.materials.map((m) => ({ name: m.subject.name, cov: materialStats(m.materials).coverage }));
    const best = withDocs.filter((m) => m.cov !== null && m.cov > 0).sort((a, b) => (b.cov as number) - (a.cov as number))[0];
    input.subjects = { count: bundle.subjects.length, best: best ? { name: best.name, pct: (best.cov as number) * 100 } : undefined };

    const dayStart = startOfDay(now).getTime();
    const names = new Map(bundle.subjects.map((s) => [s.id, s.name]));
    const next = expandOccurrences({ slots: bundle.slots, exceptions: bundle.exceptions, semester: bundle.semester, from: dayStart, to: addDays(new Date(dayStart), 7), includeCancelled: false })
      .filter((o) => o.status !== "cancelled" && o.end > now)
      .sort((a, b) => a.start - b.start)[0];
    if (next) input.nextClass = { title: names.get(next.subjectId) ?? "Class", day: format(next.start, "EEE"), time: format(next.start, "HH:mm") };

    const exam = bundle.exams.filter((e) => e.status === "upcoming" && e.startsAt > now).sort((a, b) => a.startsAt - b.startsAt)[0];
    if (exam) input.nextExam = { title: exam.title, daysLeft: Math.max(0, Math.round((startOfDay(exam.startsAt).getTime() - dayStart) / 86_400_000)) };

    const from = new Date(`${bundle.semester.startDate}T00:00:00`).getTime();
    const to = new Date(`${bundle.semester.endDate}T23:59:59`).getTime();
    if (to > from) input.elapsedPct = Math.min(100, Math.max(0, ((now - from) / (to - from)) * 100));
    return orbitModules(input);
  }, [bundle, now]);
}
