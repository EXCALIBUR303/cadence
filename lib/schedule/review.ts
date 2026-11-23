/**
 * The review table (PLAN_V2 §3.7): proposed classes from a calendar file (stage 10) or from a
 * photo of a timetable (stage 11), shown before anything is written. Each row is one weekly
 * class or one extra class on a date; the student checks its subject, kind and whether to add
 * it, and confirming writes every accepted row in one transaction (`slots.importPlan`). Pure.
 */
import type { HHmm, ID, ISODate, Semester, SlotException, SlotKind, Subject, SubjectColor, TimetableSlot, WeekFilter } from "@/lib/db/types";
import { conflictsFor } from "./grid";
import { addDaysISO, lastDateOf, weekdayOf, type IcsEvent } from "./ics";
import { weekTypeFor } from "./recurrence";
import { aliasFor, matchSubject, normalizeLabel, parseLabel } from "./trace";
import { parseISODate } from "./time";

export type RowSubject = ID | `new:${string}` | "";

export interface ReviewRow {
  /** for a weekly row, also the id its new slot gets (so the row can fly into it) */
  id: string;
  type: "weekly" | "extra";
  /** what the source said: the event's title, or the words read off the photo */
  label: string;
  /** the label without its kind ("Lab", "Lecture") or room: the subject part, used for aliases and new subjects */
  name: string;
  dayOfWeek: number;
  /** extra classes: the date */
  date?: ISODate;
  start: HHmm;
  end: HHmm;
  room?: string;
  weekFilter: WeekFilter;
  kind: SlotKind;
  subject: RowSubject;
  /** what the matcher proposed, if anything (a different pick teaches it an alias) */
  matched?: { subjectId: ID; confidence: "high" | "medium" };
  include: boolean;
  /** plain notes shown under the row ("Already in your week", "Every other week") */
  notes: string[];
  /** weekly rows: dates of the series left out or moved, inside the semester */
  cancels: ISODate[];
  moves: Array<{ date: ISODate; start: HHmm; end: HHmm }>;
}

export interface ReviewSummary {
  weekly: number;
  extra: number;
  /** events read but not proposed: all-day, outside the semester, not weekly, unrelated one-offs */
  leftOut: number;
}

type SemesterLike = Pick<Semester, "startDate" | "endDate" | "weekRotation" | "firstWeekType">;

const KIND_WORDS: Array<{ re: RegExp; kind: SlotKind }> = [
  { re: /\b(lab(?:oratory)?|practical|prac)s?\b/i, kind: "lab" },
  { re: /\b(tut(?:orial)?)s?\b/i, kind: "tutorial" },
  { re: /\bstudio\b/i, kind: "studio" },
  { re: /\b(lec(?:ture)?)s?\b/i, kind: "lecture" },
  { re: /\b(seminar|workshop|recitation)s?\b/i, kind: "other" },
];

/** The kind a title suggests ("DSA Lab", "Maths - Tutorial", "DSA-L"); lectures by default. */
export function guessKind(label: string): SlotKind {
  const own = parseLabel(label).kind;
  if (own) return own;
  for (const { re, kind } of KIND_WORDS) if (re.test(label)) return kind;
  return "lecture";
}

/** The subject part of a title: kind words, room and the separators around them taken off. */
export function subjectPart(label: string): string {
  let s = parseLabel(label).base;
  for (const { re } of KIND_WORDS) s = s.replace(re, " ");
  s = s.replace(/[([{]\s*[)\]}]/g, " ").replace(/\s+/g, " ");
  s = s.replace(/^[\s\-–—:|/,.(]+|[\s\-–—:|/,.)]+$/g, "");
  return s.trim() || label.trim();
}

/** Ways of reading a title: whole, its subject part, its pieces around " - " / ":" / "|", and any course code in it. */
function candidates(label: string): string[] {
  const out = [label, subjectPart(label)];
  for (const piece of label.split(/\s[-–—|:]\s|[|:]/)) if (piece.trim()) out.push(piece.trim(), subjectPart(piece));
  for (const m of label.matchAll(/\b([A-Z]{2,5})[\s-]?(\d{2,4}[A-Z]?)\b/gi)) out.push(`${m[1]}${m[2]}`, `${m[1]} ${m[2]}`);
  // short capitalised names inside a longer title ("DSA extra class", "Quiz: OOP")
  for (const m of label.matchAll(/\b[A-Z][A-Z&]{1,5}\b/g)) out.push(m[0]);
  return [...new Set(out.filter((c) => c.trim().length > 0))];
}

/** The subject a title names, trying each reading; a confident match beats a guess. */
export function matchTitle(label: string, subjects: Subject[]): ReviewRow["matched"] {
  let medium: ReviewRow["matched"];
  for (const c of candidates(label)) {
    const m = matchSubject(c, subjects);
    if (!m) continue;
    if (m.confidence === "high") return { subjectId: m.subject.id, confidence: "high" };
    medium ??= { subjectId: m.subject.id, confidence: "medium" };
  }
  return medium;
}

const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

const fmtDate = (d: ISODate) => {
  const t = parseISODate(d);
  return t.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
};

/**
 * Turn a calendar's events into review rows for this semester. Weekly series become one row per
 * weekday; their left-out and moved dates ride along. One-off events inside the semester become
 * extra classes, but only when their title names a subject (a dentist appointment is not a class).
 */
export function rowsFromEvents(
  events: IcsEvent[],
  ctx: { semester: SemesterLike; subjects: Subject[]; slots: TimetableSlot[]; makeId: () => string },
): { rows: ReviewRow[]; summary: ReviewSummary } {
  const { semester, subjects, slots, makeId } = ctx;
  const rows: ReviewRow[] = [];
  let leftOut = 0;

  // changed single dates of a series, by the series' UID
  const overrides = new Map<string, IcsEvent[]>();
  for (const e of events) {
    if (e.recurrenceId && e.uid) overrides.set(e.uid, [...(overrides.get(e.uid) ?? []), e]);
  }
  const inSemester = (d: ISODate) => d >= semester.startDate && d <= semester.endDate;

  for (const e of events) {
    if (e.recurrenceId) continue; // handled with its series
    if (e.cancelled || e.allDay || e.end.date !== e.start.date || e.end.time <= e.start.time) {
      leftOut++;
      continue;
    }
    const label = e.summary.trim() || "Untitled";
    const matched = matchTitle(label, subjects);
    const base = {
      label,
      name: subjectPart(label),
      start: e.start.time as HHmm,
      end: e.end.time as HHmm,
      room: e.location?.split(/\n/)[0].trim() || undefined,
      kind: guessKind(label),
      subject: (matched?.subjectId ?? "") as RowSubject,
      matched,
    };

    if (!e.rrule) {
      if (!inSemester(e.start.date) || !matched) {
        leftOut++;
        continue;
      }
      rows.push({ ...base, id: makeId(), type: "extra", date: e.start.date, dayOfWeek: weekdayOf(e.start.date), weekFilter: "all", include: true, notes: [], cancels: [], moves: [] });
      continue;
    }

    const r = e.rrule;
    if (r.freq !== "WEEKLY" || r.interval > 2) {
      leftOut++;
      continue;
    }
    const last = lastDateOf(e);
    const outside = e.start.date > semester.endDate || (last !== undefined && last < semester.startDate);
    const changed = (e.uid && overrides.get(e.uid)) || [];
    for (const day of r.byDay.length ? r.byDay : [weekdayOf(e.start.date)]) {
      const notes: string[] = [];
      const include = !outside;
      if (outside) notes.push(last && last < semester.startDate ? `Ended ${fmtDate(last)}, before this semester` : `Starts ${fmtDate(e.start.date)}, after this semester`);

      // every other week: in an A/B semester it's the week type of its first date; otherwise flag it
      let weekFilter: WeekFilter = "all";
      if (r.interval === 2) {
        const first = firstOn(e.start.date, day);
        if (semester.weekRotation === "AB") {
          weekFilter = weekTypeFor(parseISODate(first), semester);
          notes.push(`Every other week (${weekFilter} weeks)`);
        } else notes.push("Every other week: added as every week, since this semester has no A/B weeks");
      }
      // its last date on this weekday (UNTIL can fall on another day, or just past midnight)
      const lastHere = last ? addDaysISO(last, -((weekdayOf(last) - day + 7) % 7)) : undefined;
      if (!outside && lastHere && lastHere < semester.endDate) notes.push(`The calendar ends it on ${fmtDate(lastHere)}`);

      const cancels = e.exdates.filter((d) => weekdayOf(d) === day && inSemester(d));
      const moves: ReviewRow["moves"] = [];
      for (const o of changed) {
        const orig = o.recurrenceId!;
        if (weekdayOf(orig) !== day || !inSemester(orig)) continue;
        if (o.cancelled) cancels.push(orig);
        else if (o.start.date === orig && !o.allDay && o.end.time > o.start.time) {
          if (o.start.time !== base.start || o.end.time !== base.end) moves.push({ date: orig, start: o.start.time as HHmm, end: o.end.time as HHmm });
        } else cancels.push(orig); // moved to another date: off on its own date (the new date is left to the student)
      }
      const uniq = [...new Set(cancels)].sort();
      if (uniq.length) notes.push(`${uniq.length} ${uniq.length === 1 ? "date" : "dates"} off`);
      if (moves.length) notes.push(`${moves.length} ${moves.length === 1 ? "date" : "dates"} at another time`);

      rows.push({ ...base, id: makeId(), type: "weekly", dayOfWeek: day, weekFilter, include, notes, cancels: uniq, moves });
    }
  }

  // the same class twice in one file (two calendars merged): keep the first
  const seen = new Set<string>();
  const deduped = rows.filter((r) => {
    const k = `${r.type}|${normalizeLabel(r.label)}|${r.dayOfWeek}|${r.date ?? ""}|${r.start}|${r.end}|${r.weekFilter}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });

  markExisting(deduped, slots);
  const sorted = sortRows(deduped);
  return {
    rows: sorted,
    summary: { weekly: sorted.filter((r) => r.type === "weekly").length, extra: sorted.filter((r) => r.type === "extra").length, leftOut },
  };
}

/** A class already in the week (same subject, day and times) is proposed, but not ticked. */
export function markExisting(rows: ReviewRow[], slots: TimetableSlot[]): void {
  for (const r of rows) {
    if (r.type !== "weekly" || !r.subject) continue;
    if (slots.some((s) => s.subjectId === r.subject && s.dayOfWeek === r.dayOfWeek && s.start === r.start && s.end === r.end)) {
      r.include = false;
      r.notes.unshift("Already in your week");
    }
  }
}

/** The week in order (Monday first), then extra classes by date. */
export const sortRows = (rows: ReviewRow[]) =>
  rows.sort((a, b) => order(a) - order(b) || a.start.localeCompare(b.start) || (a.date ?? "").localeCompare(b.date ?? ""));

/** Monday first, Sunday last; extras after the week. */
const order = (r: ReviewRow) => (r.type === "extra" ? 10 : (r.dayOfWeek + 6) % 7);

/** The first date on or after `from` that falls on weekday `day`. */
function firstOn(from: ISODate, day: number): ISODate {
  return addDaysISO(from, (day - weekdayOf(from) + 7) % 7);
}

/** Why a ticked row can't be added yet (null when it can). */
export function rowProblem(row: ReviewRow, rows: ReviewRow[], slots: TimetableSlot[]): string | null {
  if (!row.include) return null;
  if (!row.subject) return "Choose its subject";
  if (row.end <= row.start) return "It ends before it starts";
  if (row.type === "extra" && !hostFor(row, rows, slots)) return "An extra class needs a weekly class of the same subject";
  return null;
}

/** The weekly class an extra class hangs on: an existing slot of its subject, or one this import adds. */
function hostFor(row: ReviewRow, rows: ReviewRow[], slots: TimetableSlot[]): { id: ID } | undefined {
  const day = row.dayOfWeek;
  const own = [
    ...(row.subject.startsWith("new:") ? [] : slots.filter((s) => s.subjectId === row.subject)),
    ...rows.filter((r) => r.include && r.type === "weekly" && r.subject === row.subject).map((r) => ({ id: r.id, dayOfWeek: r.dayOfWeek, kind: r.kind })),
  ];
  return own.find((s) => s.dayOfWeek === day) ?? own.find((s) => s.kind === "lecture") ?? own[0];
}

/** Other classes a ticked weekly row would sit on top of (existing ones only). */
export function rowOverlaps(row: ReviewRow, slots: TimetableSlot[]): TimetableSlot[] {
  if (row.type !== "weekly" || row.end <= row.start) return [];
  return conflictsFor({ dayOfWeek: row.dayOfWeek, start: row.start, end: row.end, weekFilter: row.weekFilter }, slots).filter(
    (s) => !(s.subjectId === row.subject && s.start === row.start && s.end === row.end),
  );
}

export interface ImportPlan {
  subjects: Subject[];
  slots: TimetableSlot[];
  exceptions: SlotException[];
  /** aliases to add to existing subjects: what the student taught us by picking a subject */
  aliases: Array<{ subjectId: ID; alias: string }>;
}

/**
 * Everything confirming writes, worked out up front (ids included, so rows can fly into their
 * slots): new subjects for "new:" picks, a slot per ticked weekly row, its left-out and moved
 * dates, and an "extra" exception per ticked extra class, hung on a weekly class of its subject.
 * Throws if any ticked row still has a problem.
 */
export function planImport(
  rows: ReviewRow[],
  ctx: { semesterId: ID; subjects: Subject[]; slots: TimetableSlot[]; makeId: () => string; colorAt: (i: number) => SubjectColor; now: number },
): ImportPlan {
  const accepted = rows.filter((r) => r.include);
  for (const r of accepted) {
    const p = rowProblem(r, rows, ctx.slots);
    if (p) throw new Error(`${r.label}: ${p}`);
  }

  // new subjects, one per distinct name
  const newIds = new Map<string, ID>();
  const subjects: Subject[] = [];
  let order = ctx.subjects.reduce((m, s) => Math.max(m, s.order), -1);
  for (const r of accepted) {
    if (!r.subject.startsWith("new:")) continue;
    const name = r.subject.slice(4).trim();
    const key = normalizeLabel(name);
    if (newIds.has(key)) continue;
    const id = ctx.makeId();
    newIds.set(key, id);
    order++;
    subjects.push({ id, semesterId: ctx.semesterId, name, color: ctx.colorAt(ctx.subjects.length + subjects.length), glyph: "book", order, archived: false, createdAt: ctx.now, updatedAt: ctx.now });
  }
  const subjectOf = (r: ReviewRow): ID => (r.subject.startsWith("new:") ? newIds.get(normalizeLabel(r.subject.slice(4).trim()))! : r.subject);

  const slots: TimetableSlot[] = [];
  const exceptions: SlotException[] = [];
  for (const r of accepted.filter((x) => x.type === "weekly")) {
    slots.push({ id: r.id, semesterId: ctx.semesterId, subjectId: subjectOf(r), dayOfWeek: r.dayOfWeek, start: r.start, end: r.end, kind: r.kind, room: r.room, weekFilter: r.weekFilter });
    for (const date of r.cancels) exceptions.push({ id: ctx.makeId(), slotId: r.id, date, type: "cancelled" });
    for (const m of r.moves) if (!r.cancels.includes(m.date)) exceptions.push({ id: ctx.makeId(), slotId: r.id, date: m.date, type: "moved", newStart: m.start, newEnd: m.end });
  }
  for (const r of accepted.filter((x) => x.type === "extra")) {
    const host = hostFor(r, rows, ctx.slots)!;
    exceptions.push({ id: ctx.makeId(), slotId: host.id, date: r.date!, type: "extra", newStart: r.start, newEnd: r.end, room: r.room });
  }

  // a pick that differs from what the matcher said teaches the subject the title's short name
  const aliases: ImportPlan["aliases"] = [];
  for (const r of accepted) {
    if (r.subject.startsWith("new:") || r.matched?.subjectId === r.subject) continue;
    const alias = aliasFor(r.name);
    if (!alias || alias.length > 40) continue;
    const s = ctx.subjects.find((x) => x.id === r.subject);
    if (!s || s.aliases?.includes(alias) || aliases.some((a) => a.subjectId === s.id && a.alias === alias)) continue;
    aliases.push({ subjectId: s.id, alias });
  }
  return { subjects, slots, exceptions, aliases };
}

/** "Monday", or "Thu 15 Jan" for an extra class. */
export function rowWhen(r: ReviewRow): string {
  if (r.type === "extra" && r.date) return parseISODate(r.date).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
  return DAY_NAMES[r.dayOfWeek];
}
