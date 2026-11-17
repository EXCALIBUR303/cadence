import { addDays } from "date-fns";
import type { AccentKey, Exam, Semester, Subject, User } from "@/lib/db/types";
import type { Repositories } from "@/lib/repositories/create";
import { atTime, toISODate } from "@/lib/schedule/time";
import { getField } from "@/lib/seeds/catalog";
import type { OnboardingDraft } from "./draft";

/** Default semester length until the student sets real dates in Schedule (Step 8). */
export const DEFAULT_SEMESTER_DAYS = 18 * 7;

export interface FinishResult {
  user: User;
  semester: Semester;
  subjects: Subject[];
  exams: Exam[];
  accent: AccentKey;
}

/**
 * Persist a completed onboarding draft. Subjects keep their draft ids, so the
 * chips on screen can fly into the Today cards with the same layout id.
 * Throws if the draft is incomplete (name, field and ≥1 subject are required).
 */
export async function finishOnboarding(
  repos: Repositories,
  draft: OnboardingDraft,
  opts: { now: number; theme: "dark" | "light"; reducedMotion: boolean },
): Promise<FinishResult> {
  const name = draft.name.trim();
  if (!name) throw new Error("Name is required");
  if (!draft.field) throw new Error("Field is required");

  const seen = new Set<string>();
  const kept = draft.subjects.filter((s) => {
    const n = s.name.trim().toLowerCase();
    if (!s.checked || !n || seen.has(n)) return false;
    seen.add(n);
    return true;
  });
  if (kept.length === 0) throw new Error("At least one subject is required");

  const field = getField(draft.field);
  const accent = field.accent;

  // Re-onboarding replaces the old on-device data rather than mixing two semesters.
  await repos.wipe();

  const user = await repos.users.save({
    name: name.slice(0, 40),
    field: draft.field,
    discipline: draft.discipline,
    degree: draft.degree ?? undefined,
    year: draft.year,
    semester: draft.semester,
    institution: draft.institution.trim() || undefined,
    accent,
    theme: opts.theme,
    reducedMotion: opts.reducedMotion,
  });

  const start = new Date(opts.now);
  const semester = await repos.semesters.create({
    userId: user.id,
    label: `Sem ${draft.semester}`,
    startDate: toISODate(start),
    endDate: toISODate(addDays(start, DEFAULT_SEMESTER_DAYS)),
    weekRotation: "none",
    firstWeekType: "A",
    holidays: [],
  });

  const subjects: Subject[] = [];
  for (const [order, s] of kept.entries()) {
    subjects.push(
      await repos.subjects.create({
        id: s.id,
        semesterId: semester.id,
        name: s.name.trim(),
        color: s.color,
        glyph: s.glyph,
        order,
      }),
    );
  }

  const byId = new Map(subjects.map((s) => [s.id, s]));
  const exams: Exam[] = [];
  for (const e of draft.exams) {
    const subject = byId.get(e.subjectId);
    if (!subject || !e.date) continue;
    const startsAt = atTime(e.date, e.time || "09:00");
    if (startsAt <= opts.now) continue; // past dates are ignored, not an error
    exams.push(
      await repos.exams.create({
        subjectId: subject.id,
        title: `${subject.name} exam`,
        kind: "final",
        startsAt,
      }),
    );
  }

  return { user, semester, subjects, exams, accent };
}
