import type { FieldId, HHmm, ISODate, SubjectColor } from "@/lib/db/types";
import { buildSeedSubjects, getField, subjectColorAt } from "@/lib/seeds/catalog";

/** The steps of onboarding, in order (blueprint §B1). */
export const STEPS = ["arrival", "name", "field", "discipline", "year", "subjects", "timetable", "assembly"] as const;
export type Step = (typeof STEPS)[number];

export interface DraftSubject {
  id: string;
  name: string;
  color: SubjectColor;
  glyph: string;
  checked: boolean;
  /** added by the student (kept when the seed list is regenerated) */
  custom: boolean;
}

export interface DraftExam {
  id: string;
  subjectId: string;
  date: ISODate | "";
  time: HHmm;
}

export type TimetableIntent = "now" | "photo" | "later";

export interface OnboardingDraft {
  name: string;
  field: FieldId | null;
  /** discipline id, or null = "keep it broad" */
  discipline: string | null;
  degree: string | null;
  year: number;
  semester: number;
  institution: string;
  subjects: DraftSubject[];
  /** which field/discipline/year the current seed list came from */
  seedKey: string | null;
  timetable: TimetableIntent | null;
  exams: DraftExam[];
}

export const EMPTY_DRAFT: OnboardingDraft = {
  name: "",
  field: null,
  discipline: null,
  degree: null,
  year: 1,
  semester: 1,
  institution: "",
  subjects: [],
  seedKey: null,
  timetable: null,
  exams: [],
};

export const MAX_NAME = 40;

const uid = () => (typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : `id-${Math.random().toString(36).slice(2)}`);

export const seedKeyOf = (d: Pick<OnboardingDraft, "field" | "discipline" | "year">) =>
  d.field ? `${d.field}/${d.discipline ?? "broad"}/${d.year}` : null;

/**
 * (Re)build the subject list when field/discipline/year changed since the last seed.
 * Seeds come pre-ticked; anything the student added by hand is kept; edits to seeded
 * names are discarded only when the programme itself changed.
 */
export function withSeededSubjects(d: OnboardingDraft): OnboardingDraft {
  const key = seedKeyOf(d);
  if (!d.field || key === d.seedKey) return d;
  const seeds = buildSeedSubjects(d.field, d.discipline, d.year).map<DraftSubject>((s) => ({
    id: uid(),
    name: s.name,
    color: s.color,
    glyph: s.glyph,
    checked: true,
    custom: false,
  }));
  const custom = d.subjects.filter((s) => s.custom);
  const subjects = [...seeds, ...custom].map((s, i) => ({ ...s, color: subjectColorAt(i) }));
  const ids = new Set(subjects.map((s) => s.id));
  return {
    ...d,
    subjects,
    seedKey: key,
    // exams pointing at subjects that no longer exist are dropped
    exams: d.exams.filter((e) => ids.has(e.subjectId)),
  };
}

export function addCustomSubject(d: OnboardingDraft, name: string): OnboardingDraft {
  const clean = name.trim().slice(0, 60);
  if (!clean) return d;
  return {
    ...d,
    subjects: [
      ...d.subjects,
      { id: uid(), name: clean, color: subjectColorAt(d.subjects.length), glyph: "book", checked: true, custom: true },
    ],
  };
}

/** Year changes move the semester to that year's first term (Year 2 → Sem 3). */
export function setYear(d: OnboardingDraft, year: number): OnboardingDraft {
  return { ...d, year, semester: year * 2 - 1 };
}

export function yearsFor(d: Pick<OnboardingDraft, "field">): number {
  return Math.min(5, d.field ? getField(d.field).years : 4);
}

/** Why the student can't continue from `step` (empty = fine). Only name, field and ≥1 subject are required. */
export function blockers(d: OnboardingDraft, step: Step): string[] {
  switch (step) {
    case "name":
      return d.name.trim() ? [] : ["Tell us what to call you."];
    case "field":
      return d.field ? [] : ["Pick the field closest to yours."];
    case "subjects": {
      const kept = d.subjects.filter((s) => s.checked && s.name.trim());
      return kept.length > 0 ? [] : ["Keep at least one subject."];
    }
    default:
      return [];
  }
}

export function nextStep(step: Step): Step {
  const i = STEPS.indexOf(step);
  return STEPS[Math.min(i + 1, STEPS.length - 1)];
}

export function prevStep(step: Step): Step {
  const i = STEPS.indexOf(step);
  return STEPS[Math.max(i - 1, 0)];
}

export function newExam(d: OnboardingDraft): DraftExam {
  const first = d.subjects.find((s) => s.checked);
  return { id: uid(), subjectId: first?.id ?? "", date: "", time: "09:00" };
}
