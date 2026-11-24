import type { ID } from "@/lib/db/types";
import type { Repositories } from "@/lib/repositories/create";

/** What the "What are you studying?" picker offers: the semester's subjects, each with its PDFs. */
export interface FocusTargets {
  subjects: { id: ID; name: string; color: string; pdfs: { id: ID; title: string }[] }[];
}

export async function loadFocusTargets(repos: Repositories): Promise<FocusTargets> {
  const user = await repos.users.current();
  const semester = user ? await repos.semesters.current(user.id) : undefined;
  if (!semester) return { subjects: [] };
  const subjects = await repos.subjects.listBySemester(semester.id);
  const out: FocusTargets["subjects"] = [];
  for (const s of subjects) {
    const mats = await repos.materials.listBySubject(s.id);
    out.push({ id: s.id, name: s.name, color: s.color, pdfs: mats.filter((m) => m.kind === "pdf").sort((a, b) => a.order - b.order).map((m) => ({ id: m.id, title: m.title })) });
  }
  return { subjects: out };
}
