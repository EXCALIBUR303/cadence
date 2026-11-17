"use client";

import type { Deadline, Exam, ID, MaterialGroup, Semester, Subject, TimetableSlot, User } from "@/lib/db/types";
import { useLiveQuery } from "@/lib/repositories/react";

export interface ScheduleData {
  user: User;
  semester: Semester;
  subjects: Subject[];
  groupsBySubject: Record<ID, MaterialGroup[]>;
  slots: TimetableSlot[];
  exams: Exam[];
  deadlines: Deadline[];
}

/**
 * Everything the Schedule editor shows, as one live query. `undefined` until the first
 * read, `null` when onboarding hasn't happened yet.
 */
export function useScheduleData(): ScheduleData | null | undefined {
  return useLiveQuery(
    async (r): Promise<ScheduleData | null> => {
      const user = await r.users.current();
      const semester = user ? await r.semesters.current(user.id) : undefined;
      if (!user || !semester) return null;
      const [subjects, slots, exams, deadlines] = await Promise.all([
        r.subjects.listBySemester(semester.id),
        r.slots.listBySemester(semester.id),
        r.exams.listAll(),
        r.deadlines.listAll(),
      ]);
      const groupsBySubject: ScheduleData["groupsBySubject"] = {};
      for (const s of subjects) groupsBySubject[s.id] = await r.materialGroups.listBySubject(s.id);
      const ids = new Set(subjects.map((s) => s.id));
      return {
        user,
        semester,
        subjects,
        groupsBySubject,
        slots,
        // archived subjects' exams still exist; show only this semester's
        exams: exams.filter((e) => ids.has(e.subjectId)),
        deadlines: deadlines.filter((d) => !d.subjectId || ids.has(d.subjectId)),
      };
    },
    [],
    { cacheKey: "schedule-data" },
  );
}
