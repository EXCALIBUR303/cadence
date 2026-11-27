import type { Deadline, Exam, FocusLogEntry, Material, MaterialGroup, Semester, StudySession, Subject } from "@/lib/db/types";
import type { Repositories } from "@/lib/repositories/create";

/** The rows behind the Progress page: everything the analytics functions read, nothing computed. */
export interface ProgressInputs {
  semester?: Pick<Semester, "startDate" | "endDate" | "label">;
  subjects: Pick<Subject, "id" | "name" | "color" | "glyph">[];
  groups: MaterialGroup[];
  materials: Material[];
  exams: Exam[];
  deadlines: Deadline[];
  sessions: StudySession[];
  focus: FocusLogEntry[];
}

export const NO_PROGRESS: ProgressInputs = { subjects: [], groups: [], materials: [], exams: [], deadlines: [], sessions: [], focus: [] };

export async function loadProgress(repos: Repositories): Promise<ProgressInputs> {
  const user = await repos.users.current();
  const semester = user ? await repos.semesters.current(user.id) : undefined;
  if (!semester) return NO_PROGRESS;
  const subjects = await repos.subjects.listBySemester(semester.id);
  const ids = new Set(subjects.map((s) => s.id));
  const perSubject = await Promise.all(subjects.map(async (s) => ({ groups: await repos.materialGroups.listBySubject(s.id), materials: await repos.materials.listBySubject(s.id) })));
  const materials = perSubject.flatMap((p) => p.materials);
  const materialIds = new Set(materials.map((m) => m.id));
  const [exams, deadlines, sessions, focus] = await Promise.all([repos.exams.listAll(), repos.deadlines.listAll(), repos.studySessions.listAll(), repos.focusLog.listAll()]);
  return {
    semester: { startDate: semester.startDate, endDate: semester.endDate, label: semester.label },
    subjects: subjects.map((s) => ({ id: s.id, name: s.name, color: s.color, glyph: s.glyph })),
    groups: perSubject.flatMap((p) => p.groups),
    materials,
    exams: exams.filter((e) => ids.has(e.subjectId)),
    deadlines: deadlines.filter((d) => !d.subjectId || ids.has(d.subjectId)),
    // only the reading of PDFs that still belong to this semester
    sessions: sessions.filter((s) => materialIds.has(s.materialId)),
    focus,
  };
}

/**
 * Subjects ordered for the Progress charts: the one with the nearest upcoming exam first, then
 * those with a later exam, then those with none (by name). What is due soonest is read first.
 */
export function bySoonestExam<T extends { id: string; name: string }>(subjects: T[], exams: Pick<Exam, "subjectId" | "startsAt" | "status">[], now: number): T[] {
  const next = new Map<string, number>();
  for (const e of exams) if (e.status === "upcoming" && e.startsAt > now) next.set(e.subjectId, Math.min(next.get(e.subjectId) ?? Infinity, e.startsAt));
  return [...subjects].sort((a, b) => (next.get(a.id) ?? Infinity) - (next.get(b.id) ?? Infinity) || a.name.localeCompare(b.name));
}

/** "12 h 30 min" / "45 min"; an empty history is shown by the caller, not here. */
export function studyTimeLabel(ms: number): { value: number; unit: "h" | "min" } {
  const min = Math.round(ms / 60_000);
  return min >= 60 ? { value: Math.round((ms / 3_600_000) * 10) / 10, unit: "h" } : { value: min, unit: "min" };
}
