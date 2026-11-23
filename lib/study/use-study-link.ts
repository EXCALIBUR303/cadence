"use client";

import { studyHref } from "@/lib/routes";
import { useLiveQuery } from "@/lib/repositories/react";

/**
 * Where the sidebar's Study item goes: the PDF the student last read (it reopens on its own page),
 * or the subject list when nothing has been read yet. Study has no page of its own: it is always
 * one PDF.
 */
export function useStudyLink(): { href: string; resumable: boolean; title?: string } {
  const last = useLiveQuery(
    async (r) => {
      const session = await r.studySessions.latest();
      if (!session) return null;
      const m = await r.materials.get(session.materialId);
      return m ? { subjectId: m.subjectId, materialId: m.id, title: m.title } : null;
    },
    [],
    { cacheKey: "study-link" },
  );
  return last ? { href: studyHref(last.subjectId, last.materialId), resumable: true, title: last.title } : { href: "/subjects", resumable: false };
}
