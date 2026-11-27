/**
 * The Orbit landing's maths and words (docs/v3/ARCHITECTURE.md §5.2). Pure, so both are
 * unit-tested: where each module sits on the ring for a given rotation, which one is at the
 * front, how the keyboard moves around it, and what each module says for a returning visitor
 * (their own numbers) and for a new one (one honest sentence, never invented figures).
 */

export const ORBIT_IDS = ["study", "subjects", "schedule", "exams", "progress"] as const;
export type OrbitId = (typeof ORBIT_IDS)[number];

/** The ring turns once every 60 seconds. */
export const SECONDS_PER_TURN = 60;
export const DEG_PER_SECOND = 360 / SECONDS_PER_TURN;

/** The angle (degrees) module `i` sits at when the ring is not rotated: module 0 at the front (90°, towards the viewer). */
export function slotBase(i: number, n: number = ORBIT_IDS.length): number {
  return 90 + (i * 360) / n;
}

/** Fold any angle into (-180, 180]. */
export function wrap180(a: number): number {
  const m = (((a % 360) + 360) % 360);
  return m > 180 ? m - 360 : m;
}

/** A point on the ring's plane for an angle in degrees (x to the right, y towards the viewer). */
export function ringPoint(angleDeg: number, radius: number): { x: number; y: number } {
  const r = (angleDeg * Math.PI) / 180;
  return { x: Math.cos(r) * radius, y: Math.sin(r) * radius };
}

/** Where module `i` is for a ring rotation, in degrees. */
export function angleOf(i: number, rotation: number, n: number = ORBIT_IDS.length): number {
  return slotBase(i, n) + rotation;
}

/** 0 at the back of the ring, 1 at the front: used to dim what is behind. */
export function depthOf(angleDeg: number): number {
  return (Math.sin((angleDeg * Math.PI) / 180) + 1) / 2;
}

/** The module nearest the front for a rotation. */
export function frontIndex(rotation: number, n: number = ORBIT_IDS.length): number {
  let best = 0;
  let bestDist = Infinity;
  for (let i = 0; i < n; i++) {
    const d = Math.abs(wrap180(angleOf(i, rotation, n) - 90));
    if (d < bestDist) {
      best = i;
      bestDist = d;
    }
  }
  return best;
}

/**
 * The rotation that brings module `i` to the front, the short way round from `from` (so the ring
 * never spins a full turn to reach a neighbour).
 */
export function rotationToFront(i: number, from: number, n: number = ORBIT_IDS.length): number {
  const want = 90 - slotBase(i, n); // the rotation (mod 360) at which module i is at the front
  return from + wrap180(want - from);
}

/** Arrow keys, Home and End around the ring (wrapping); null for any other key. */
export function nextIndex(i: number, key: string, n: number = ORBIT_IDS.length): number | null {
  switch (key) {
    case "ArrowRight":
    case "ArrowDown":
      return (i + 1) % n;
    case "ArrowLeft":
    case "ArrowUp":
      return (i - 1 + n) % n;
    case "Home":
      return 0;
    case "End":
      return n - 1;
    default:
      return null;
  }
}

/** What the visitor's own data says; every field is optional because a new visitor has none. */
export type OrbitInput = {
  returning: boolean;
  study?: { title: string; page: number; href: string };
  subjects?: { count: number; best?: { name: string; pct: number } };
  nextClass?: { title: string; day: string; time: string };
  nextExam?: { title: string; daysLeft: number };
  /** share of the semester that has passed, 0 to 100 */
  elapsedPct?: number;
};

export type OrbitModule = { id: OrbitId; name: string; headline: string; detail: string; href: string };

const NEW = { study: "Read in one place", subjects: "Every subject in order", schedule: "Your week on one timetable", exams: "Exams, counted down", progress: "See where you stand" } as const;
const EXPLAIN = {
  study: "Open a PDF, take notes beside it, and mark each unit revised.",
  subjects: "Drop in your lecture PDFs and group them into units.",
  schedule: "Add classes by hand, from a calendar file, or from a photo of your timetable.",
  exams: "Choose which units each exam covers and see how ready you are.",
  progress: "Revision coverage for every subject, and how much of the semester has gone.",
} as const;

const days = (n: number) => (n <= 0 ? "today" : n === 1 ? "tomorrow" : `in ${n} days`);

/** The five modules' words. A new visitor's modules all lead to onboarding; a returning visitor's to their own section. */
export function orbitModules(input: OrbitInput): OrbitModule[] {
  const { returning } = input;
  const mk = (id: OrbitId, name: string, headline: string, detail: string, href: string): OrbitModule => ({ id, name, headline, detail, href: returning ? href : "/onboarding" });
  return [
    returning
      ? input.study
        ? mk("study", "Study", input.study.title, `Back to page ${input.study.page}`, input.study.href)
        : mk("study", "Study", "Pick a PDF", "Open one from a subject and it will reopen on its page.", "/subjects")
      : mk("study", "Study", NEW.study, EXPLAIN.study, "/onboarding"),
    returning && input.subjects
      ? mk(
          "subjects",
          "Subjects",
          `${input.subjects.count} ${input.subjects.count === 1 ? "subject" : "subjects"}`,
          input.subjects.best ? `Best: ${input.subjects.best.name}, ${Math.round(input.subjects.best.pct)}% revised` : "None revised yet",
          "/subjects",
        )
      : mk("subjects", "Subjects", NEW.subjects, EXPLAIN.subjects, "/subjects"),
    returning
      ? input.nextClass
        ? mk("schedule", "Schedule", input.nextClass.title, `Next class: ${input.nextClass.day} ${input.nextClass.time}`, "/schedule")
        : mk("schedule", "Schedule", "No classes this week", "Add your timetable in Schedule.", "/schedule")
      : mk("schedule", "Schedule", NEW.schedule, EXPLAIN.schedule, "/schedule"),
    returning
      ? input.nextExam
        ? mk("exams", "Exams", input.nextExam.title, `Exam ${days(input.nextExam.daysLeft)}`, "/schedule?tab=exams")
        : mk("exams", "Exams", "No exam yet", "Add one in Schedule and it counts down here.", "/schedule?tab=exams")
      : mk("exams", "Exams", NEW.exams, EXPLAIN.exams, "/schedule?tab=exams"),
    returning && input.elapsedPct !== undefined
      ? // Progress has no page of its own until the Progress screen exists: Today carries the semester for now
        mk("progress", "Progress", `${Math.round(input.elapsedPct)}% of the semester`, "has gone by", "/progress")
      : mk("progress", "Progress", NEW.progress, EXPLAIN.progress, "/progress"),
  ];
}
