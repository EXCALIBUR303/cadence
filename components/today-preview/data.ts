/** Static demo data for the Today preview (not the real data layer). */
export const HOUR = 3_600_000;
export const DAY = 24 * HOUR;

const t = (day: number, h: number, m = 0) => new Date(2026, 10, day, h, m).getTime();

/** Monday 16 Nov 2026, 12:00 */
export const NOW = t(16, 12);

export const subjects = [
  { id: "thermo", name: "Thermodynamics", color: "var(--subject-1)", cover: 4 / 6, line: "exam in 3d" },
  { id: "dsa", name: "Data Structures", color: "var(--subject-5)", cover: 3 / 6, line: "lab Thursday" },
  { id: "signals", name: "Signals & Systems", color: "var(--subject-7)", cover: 5 / 6, line: "next in 14m" },
  { id: "maths", name: "Engineering Maths", color: "var(--subject-3)", cover: 2 / 6, line: "exam in 9d" },
  { id: "evs", name: "Environmental Sci", color: "var(--subject-9)", cover: 1 / 6, line: "2 deadlines" },
] as const;

/** Day timeline runs 08:00 – 20:00. */
export const DAY_START = t(16, 8);
export const DAY_END = t(16, 20);

export const classes = [
  { id: "c1", subject: "dsa", label: "DSA", start: t(16, 8), end: t(16, 9, 30), color: "var(--subject-5)" },
  { id: "c2", subject: "maths", label: "Maths", start: t(16, 10), end: t(16, 11, 30), color: "var(--subject-3)" },
  { id: "c3", subject: "signals", label: "Signals lab", start: t(16, 12, 14), end: t(16, 14, 0), color: "var(--subject-7)" },
  { id: "c4", subject: "thermo", label: "Thermo tut.", start: t(16, 16), end: t(16, 17), color: "var(--subject-1)" },
] as const;

export const deadlinesToday = [{ id: "hw3", title: "HW3 · Signals", at: t(16, 18) }];

export const exams = [
  { id: "thermo", subject: "Thermodynamics", color: "var(--subject-1)", at: t(19, 17), cover: 4 / 6, units: "4 of 6 units revised" },
  { id: "maths", subject: "Engineering Maths", color: "var(--subject-3)", at: t(25, 10), cover: 2 / 6, units: "2 of 6 units revised" },
  { id: "dsa", subject: "Data Structures", color: "var(--subject-5)", at: t(30, 14), cover: 3 / 6, units: "3 of 6 units revised" },
];

export const deadlines = [
  { id: "hw3", title: "HW3", sub: "Signals", at: t(16, 18), tone: "now" as const },
  { id: "rec", title: "Lab record", sub: "DSA", at: t(20, 17), tone: "near" as const },
  { id: "ass", title: "Assignment 2", sub: "Maths", at: t(24, 23), tone: "near" as const },
];

export function split(ms: number) {
  const left = Math.max(0, ms);
  return { d: Math.floor(left / DAY), h: Math.floor((left % DAY) / HOUR), m: Math.floor((left % HOUR) / 60_000) };
}
