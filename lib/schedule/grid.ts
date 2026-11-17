import type { HHmm, TimetableSlot, WeekFilter } from "@/lib/db/types";

/**
 * Week-grid maths for the timetable editor (blueprint §E3: paint a range, pick a
 * subject, repeat). Pure and unit-tested; the screen only turns pointer positions
 * into minutes and back.
 */

export const SNAP_MIN = 5;
/** A click without a drag paints this long. */
export const CLICK_PAINT_MIN = 60;
export const MIN_SLOT_MIN = 15;
export const DEFAULT_START_HOUR = 8;
export const DEFAULT_END_HOUR = 18;

/** Monday-first display order of JS getDay() values. */
export const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0] as const;
export const DAY_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;
export const DAY_LONG = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"] as const;

export function toMinutes(t: HHmm): number {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + m;
}

export function toHHmm(minutes: number): HHmm {
  const m = Math.max(0, Math.min(24 * 60 - 1, Math.round(minutes)));
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
}

/** Strictly valid "HH:mm" (as produced by <input type="time">). */
export function isHHmm(v: string): v is HHmm {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(v);
}

export function snap(minutes: number, step = SNAP_MIN): number {
  return Math.round(minutes / step) * step;
}

/** Visible days: Mon–Sat always, Sunday only when asked for or when a class is on it. */
export function visibleDays(slots: Pick<TimetableSlot, "dayOfWeek">[], showSunday: boolean): number[] {
  const sundayUsed = slots.some((s) => s.dayOfWeek === 0);
  return WEEK_ORDER.filter((d) => d !== 0 || showSunday || sundayUsed);
}

export interface GridRange {
  /** minutes from midnight at the top of the grid */
  startMin: number;
  /** minutes from midnight at the bottom */
  endMin: number;
}

/** 08:00–18:00 by default, grown to whole hours around any class outside it. */
export function gridRange(slots: Pick<TimetableSlot, "start" | "end">[]): GridRange {
  let start = DEFAULT_START_HOUR * 60;
  let end = DEFAULT_END_HOUR * 60;
  for (const s of slots) {
    start = Math.min(start, Math.floor(toMinutes(s.start) / 60) * 60);
    end = Math.max(end, Math.ceil(toMinutes(s.end) / 60) * 60);
  }
  return { startMin: Math.max(0, start), endMin: Math.min(24 * 60, end) };
}

export function minutesToY(minutes: number, range: GridRange, pxPerHour: number): number {
  return ((minutes - range.startMin) / 60) * pxPerHour;
}

export function yToMinutes(y: number, range: GridRange, pxPerHour: number, step = SNAP_MIN): number {
  const raw = range.startMin + (y / pxPerHour) * 60;
  return Math.min(range.endMin, Math.max(range.startMin, snap(raw, step)));
}

/**
 * The slot a paint gesture makes. A tiny drag (or a click) paints an hour from the
 * press point; a real drag paints exactly what was swept, in whichever direction.
 */
export function paintRange(
  y0: number,
  y1: number,
  range: GridRange,
  pxPerHour: number,
): { start: HHmm; end: HHmm } {
  const a = yToMinutes(y0, range, pxPerHour);
  const b = yToMinutes(y1, range, pxPerHour);
  let lo = Math.min(a, b);
  let hi = Math.max(a, b);
  if (hi - lo < MIN_SLOT_MIN) {
    lo = a;
    hi = Math.min(range.endMin, lo + CLICK_PAINT_MIN);
    if (hi - lo < MIN_SLOT_MIN) lo = Math.max(range.startMin, hi - CLICK_PAINT_MIN);
  }
  return { start: toHHmm(lo), end: toHHmm(hi) };
}

/** Move a slot by `deltaMin`, keeping its length and staying inside the day. */
export function moveSlotTimes(start: HHmm, end: HHmm, deltaMin: number): { start: HHmm; end: HHmm } {
  const len = toMinutes(end) - toMinutes(start);
  const s = Math.min(24 * 60 - len - 1, Math.max(0, snap(toMinutes(start) + deltaMin)));
  return { start: toHHmm(s), end: toHHmm(s + len) };
}

/** Drag the bottom edge: the end moves, the start stays, never shorter than the minimum. */
export function resizeSlotEnd(start: HHmm, end: HHmm, deltaMin: number): { start: HHmm; end: HHmm } {
  const s = toMinutes(start);
  const e = Math.min(24 * 60 - 1, Math.max(s + MIN_SLOT_MIN, snap(toMinutes(end) + deltaMin)));
  return { start, end: toHHmm(e) };
}

/** Do two week filters ever meet? ("all" meets everything; A never meets B.) */
export function weekFiltersMeet(a: WeekFilter, b: WeekFilter): boolean {
  return a === "all" || b === "all" || a === b;
}

type Timed = Pick<TimetableSlot, "dayOfWeek" | "start" | "end" | "weekFilter">;

export function slotsOverlap(a: Timed, b: Timed): boolean {
  return (
    a.dayOfWeek === b.dayOfWeek &&
    weekFiltersMeet(a.weekFilter, b.weekFilter) &&
    a.start < b.end &&
    b.start < a.end
  );
}

/** Existing slots a candidate would collide with (ignoring `ignoreId`). */
export function conflictsFor<T extends Timed & { id: string }>(candidate: Timed, existing: T[], ignoreId?: string): T[] {
  return existing.filter((s) => s.id !== ignoreId && slotsOverlap(candidate, s));
}

export interface PlacedSlot<T> {
  slot: T;
  /** column index within an overlap cluster */
  col: number;
  /** number of columns in the cluster (so width = 1 / cols) */
  cols: number;
}

/**
 * Lay out one day's slots side by side where they overlap (batches, A/B weeks),
 * full width where they don't. Greedy column assignment inside each cluster.
 */
export function layoutDay<T extends Pick<TimetableSlot, "start" | "end">>(slots: T[]): PlacedSlot<T>[] {
  const sorted = [...slots].sort((a, b) => a.start.localeCompare(b.start) || a.end.localeCompare(b.end));
  const out: PlacedSlot<T>[] = [];
  let cluster: PlacedSlot<T>[] = [];
  let clusterEnd = "";
  const flush = () => {
    const cols = cluster.reduce((m, p) => Math.max(m, p.col + 1), 1);
    for (const p of cluster) p.cols = cols;
    out.push(...cluster);
    cluster = [];
  };
  for (const slot of sorted) {
    if (cluster.length && slot.start >= clusterEnd) flush();
    // first column whose last slot has ended
    const lastEnds: string[] = [];
    for (const p of cluster) lastEnds[p.col] = p.slot.end > (lastEnds[p.col] ?? "") ? p.slot.end : lastEnds[p.col];
    let col = lastEnds.findIndex((e) => e <= slot.start);
    if (col === -1) col = lastEnds.length;
    cluster.push({ slot, col, cols: 1 });
    clusterEnd = clusterEnd > slot.end ? clusterEnd : slot.end;
  }
  if (cluster.length) flush();
  return out;
}

/** "09:00–10:00 · 60 min" */
export function describeRange(start: HHmm, end: HHmm): string {
  const len = toMinutes(end) - toMinutes(start);
  return `${start}–${end} · ${len} min`;
}
