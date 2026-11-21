import type { HHmm, ID, ISODate, SlotException, Subject, TimetableSlot } from "@/lib/db/types";
import type { Result } from "./forms";
import { isHHmm } from "./grid";
import { atTime, parseISODate, toISODate } from "./time";

/**
 * One-off changes to the week (PLAN_V2 §3.3): a class moved for one date, a class skipped, an
 * extra class. The engine (`expandOccurrences`) already applies them; these are the pure pieces
 * the forms and the Schedule's Changes list need. Strings in, rows or a message out.
 */

const isISO = (v: string): v is ISODate => /^\d{4}-\d{2}-\d{2}$/.test(v) && toISODate(parseISODate(v)) === v;

export interface TimeForm {
  start: string;
  end: string;
  room: string;
}

/** A class's new time (and room) for one date. Classes never cross midnight. */
export function parseClassTime(f: TimeForm): Result<{ start: HHmm; end: HHmm; room?: string }> {
  if (!isHHmm(f.start)) return { ok: false, error: "Give the class a start time.", field: "start" };
  if (!isHHmm(f.end)) return { ok: false, error: "Give the class an end time.", field: "end" };
  if (f.end <= f.start) return { ok: false, error: "The class has to end after it starts (on the same day).", field: "end" };
  const room = f.room.trim();
  return { ok: true, value: { start: f.start, end: f.end, room: room || undefined } };
}

/**
 * The slot an extra class hangs off. An extra borrows its subject, kind and faculty from one of
 * the subject's weekly slots (that is how `SlotException` is keyed), so a subject with no slot
 * can't have one yet. Prefer a slot on the same weekday, then a lecture, then any.
 */
export function slotForExtra(slots: TimetableSlot[], subjectId: ID, date: ISODate): TimetableSlot | undefined {
  const own = slots.filter((s) => s.subjectId === subjectId);
  const day = parseISODate(date).getDay();
  return own.find((s) => s.dayOfWeek === day) ?? own.find((s) => s.kind === "lecture") ?? own[0];
}

export interface ExtraForm extends TimeForm {
  subjectId: string;
  date: string;
}

export function parseExtraClass(
  f: ExtraForm,
  slots: TimetableSlot[],
  semester: { startDate: ISODate; endDate: ISODate },
): Result<{ slotId: ID; date: ISODate; start: HHmm; end: HHmm; room?: string }> {
  if (!f.subjectId) return { ok: false, error: "Pick the subject.", field: "subject" };
  if (!isISO(f.date)) return { ok: false, error: "Pick the date.", field: "date" };
  if (f.date < semester.startDate || f.date > semester.endDate) return { ok: false, error: "That date is outside this semester.", field: "date" };
  const slot = slotForExtra(slots, f.subjectId, f.date);
  if (!slot) return { ok: false, error: "This subject has no class in your week yet. Add one in Schedule first.", field: "subject" };
  const time = parseClassTime(f);
  if (!time.ok) return time;
  return { ok: true, value: { slotId: slot.id, date: f.date, ...time.value } };
}

export interface ChangeRow {
  id: ID;
  type: SlotException["type"];
  subjectId: ID;
  subject: string;
  date: ISODate;
  /** when it happens now (moved/extra), or when it would have (skipped) */
  start: number;
  end: number;
  /** the regular time, for a moved class */
  was?: { start: number; end: number };
  room?: string;
}

/**
 * The Changes list: every skipped, moved and extra class from `today` on, soonest first.
 * Exceptions whose slot is gone (or belongs to another semester) are left out.
 */
export function upcomingChanges(
  exceptions: SlotException[],
  slots: TimetableSlot[],
  subjects: Pick<Subject, "id" | "name">[],
  today: ISODate,
): ChangeRow[] {
  const slotById = new Map(slots.map((s) => [s.id, s]));
  const nameById = new Map(subjects.map((s) => [s.id, s.name]));
  const rows: ChangeRow[] = [];
  for (const ex of exceptions) {
    if (ex.date < today) continue;
    const slot = slotById.get(ex.slotId);
    if (!slot) continue;
    const regular = { start: atTime(ex.date, slot.start), end: atTime(ex.date, slot.end) };
    const now = { start: atTime(ex.date, ex.newStart ?? slot.start), end: atTime(ex.date, ex.newEnd ?? slot.end) };
    rows.push({
      id: ex.id,
      type: ex.type,
      subjectId: slot.subjectId,
      subject: nameById.get(slot.subjectId) ?? "Class",
      date: ex.date,
      ...(ex.type === "cancelled" ? regular : now),
      was: ex.type === "moved" ? regular : undefined,
      room: ex.room ?? slot.room,
    });
  }
  return rows.sort((a, b) => a.start - b.start || a.id.localeCompare(b.id));
}

/** Classes (not skipped) that a class at `start`–`end` would overlap, other than itself. */
export function clashes<T extends { id: string; start: number; end: number; status?: string }>(start: number, end: number, others: T[], selfId?: string): T[] {
  return others.filter((o) => o.id !== selfId && o.status !== "cancelled" && o.start < end && o.end > start);
}

/**
 * Lanes for a day's classes that overlap (a moved or extra class landing on another one):
 * each class gets a lane and the number of lanes its overlapping group needs. Classes that
 * overlap nothing get lane 0 of 1, so a normal day looks exactly as before.
 */
export function dayLanes<T extends { id: string; start: number; end: number }>(classes: T[]): Map<string, { lane: number; lanes: number }> {
  const out = new Map<string, { lane: number; lanes: number }>();
  const sorted = [...classes].sort((a, b) => a.start - b.start || a.end - b.end || a.id.localeCompare(b.id));
  let group: { id: string; lane: number }[] = [];
  let laneEnds: number[] = [];
  let groupEnd = -Infinity;
  const close = () => {
    for (const g of group) out.set(g.id, { lane: g.lane, lanes: laneEnds.length });
    group = [];
    laneEnds = [];
  };
  for (const c of sorted) {
    if (c.start >= groupEnd) close();
    let lane = laneEnds.findIndex((e) => e <= c.start);
    if (lane === -1) lane = laneEnds.push(c.end) - 1;
    else laneEnds[lane] = c.end;
    group.push({ id: c.id, lane });
    groupEnd = Math.max(groupEnd === -Infinity ? c.end : groupEnd, c.end);
  }
  close();
  return out;
}
