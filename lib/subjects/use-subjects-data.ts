"use client";

import type { ID, Material, MaterialGroup, Subject } from "@/lib/db/types";
import { useLiveQuery } from "@/lib/repositories/react";

export interface SubjectsData {
  semesterId: ID;
  subjects: Subject[];
  groupsBySubject: Record<ID, MaterialGroup[]>;
  materialsBySubject: Record<ID, Material[]>;
}

/** Cache key shared by the Subjects grid and the Subject page so the card→page morph renders at once. */
export const SUBJECTS_DATA_KEY = "subjects-data";

/**
 * All subjects of the current semester with their units and materials. `undefined` until
 * the first read; `null` when onboarding hasn't happened.
 */
export function useSubjectsData(): SubjectsData | null | undefined {
  return useLiveQuery(
    async (r): Promise<SubjectsData | null> => {
      const user = await r.users.current();
      const semester = user ? await r.semesters.current(user.id) : undefined;
      if (!semester) return null;
      const subjects = await r.subjects.listBySemester(semester.id);
      const groupsBySubject: SubjectsData["groupsBySubject"] = {};
      const materialsBySubject: SubjectsData["materialsBySubject"] = {};
      for (const s of subjects) {
        [groupsBySubject[s.id], materialsBySubject[s.id]] = await Promise.all([
          r.materialGroups.listBySubject(s.id),
          r.materials.listBySubject(s.id),
        ]);
      }
      return { semesterId: semester.id, subjects, groupsBySubject, materialsBySubject };
    },
    [],
    { cacheKey: SUBJECTS_DATA_KEY },
  );
}
