/**
 * The sample semester the landing page (/welcome) shows. Made up, and labelled "sample" on the
 * page; nothing here is a claim about real students. Times are on the visitor's own day, so the
 * dial reads like their today.
 */
import type { RailExam, StripClass } from "@/lib/today/model";

/** `short` labels a block on wide screens, `code` (two letters) on phones, where an hour is ~28 px. */
export type DemoSubject = { id: string; name: string; short: string; code: string; color: string };

export const DEMO_SUBJECTS: DemoSubject[] = [
  { id: "thermo", name: "Thermodynamics", short: "Thermo", code: "TH", color: "var(--subject-1)" },
  { id: "dsa", name: "Data Structures", short: "DSA", code: "DS", color: "var(--subject-6)" },
  { id: "linalg", name: "Linear Algebra", short: "LinAlg", code: "LA", color: "var(--subject-4)" },
  { id: "circuits", name: "Circuits", short: "Circuits", code: "CI", color: "var(--subject-2)" },
  { id: "ethics", name: "Engineering Ethics", short: "Ethics", code: "ET", color: "var(--subject-8)" },
];

const S = Object.fromEntries(DEMO_SUBJECTS.map((s) => [s.id, s])) as Record<string, DemoSubject>;

/** A week of classes: day 0 = Monday … 4 = Friday, hours as decimals (9.5 = 09:30). */
export type WeekBlock = { id: string; day: number; start: number; end: number; subject: DemoSubject };

export const DEMO_WEEK: WeekBlock[] = (
  [
    [0, 9, 10.5, "thermo"],
    [0, 11, 12, "dsa"],
    [0, 14, 16, "circuits"],
    [1, 8.5, 10, "linalg"],
    [1, 10.5, 12, "thermo"],
    [1, 14.5, 16, "ethics"],
    [2, 9, 10, "dsa"],
    [2, 11, 12.5, "linalg"],
    [2, 14, 17, "circuits"],
    [3, 9, 10.5, "thermo"],
    [3, 13, 14.5, "dsa"],
    [4, 10, 11.5, "linalg"],
    [4, 12, 13.5, "ethics"],
  ] as const
).map(([day, start, end, id], i) => ({ id: `w${i}`, day, start, end, subject: S[id] }));

/** The board's hours: 08:00 to 18:00. */
export const WEEK_FROM = 8;
export const WEEK_TO = 18;

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

function at(now: number, hours: number): number {
  const d = new Date(now);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() + hours * HOUR;
}

/** Today's sample classes, deadline and nearest exam, for the hero dial. */
export function demoToday(now: number): { classes: StripClass[]; pins: { id: string; title: string; at: number }[]; exam: RailExam } {
  const day: Array<[number, number, string]> = [
    [9, 10.5, "thermo"],
    [11, 12, "dsa"],
    [14, 15.5, "linalg"],
    [16, 17, "circuits"],
  ];
  const classes: StripClass[] = day.map(([a, b, id], i) => ({
    id: `c${i}`,
    subjectId: id,
    title: S[id].name,
    start: at(now, a),
    end: at(now, b),
    color: S[id].color,
  }));
  const exam = demoExams(now)[0];
  return {
    classes,
    pins: [{ id: "p0", title: "Lab report 3", at: at(now, 21) }],
    // the dial only reads the exam's time, colour and names
    exam: { id: exam.id, subjectId: exam.subject.id, subject: exam.subject.name, title: exam.title, color: exam.subject.color, at: exam.at } as RailExam,
  };
}

export type DemoExam = { id: string; subject: DemoSubject; title: string; at: number; units: number; revised: number };

/** Three exams 12, 19 and 26 days out (calendar days), at 09:30. */
export function demoExams(now: number): DemoExam[] {
  const rows: Array<[string, number, number, number]> = [
    ["thermo", 12, 6, 4],
    ["dsa", 19, 5, 2],
    ["linalg", 26, 6, 1],
  ];
  return rows.map(([id, days, units, revised]) => ({
    id: `e-${id}`,
    subject: S[id],
    title: `${S[id].name} final`,
    at: at(now, 9.5) + days * DAY,
    units,
    revised,
  }));
}

/** The sample PDF page and the note that points at it. Original text. */
export const DEMO_PAGE = {
  course: "Thermodynamics · Lecture 7",
  page: 37,
  query: "entropy",
  /** total matches in the whole (imaginary) PDF; the page shows the 1st to 3rd */
  total: 7,
  paragraphs: [
    "A process that runs on its own in one direction never runs back by itself. Heat flows from the hot block to the cold one, and the reverse needs work from outside.",
    "We measure that one-way-ness with entropy. For a reversible step, the change in entropy is the heat taken in divided by the temperature at which it is taken in.",
    "Second law: the entropy of an isolated system never decreases. It stays constant only for an ideal, reversible process.",
  ],
  note: "Entropy of an isolated system never decreases",
};
