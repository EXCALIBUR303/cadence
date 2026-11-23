/**
 * Reading a timetable photo (PLAN_V2 §3.7, stage 11), the part that needs no OCR: the words the
 * OCR found are placed on the week grid through the photo's alignment, and the words that land
 * in one grid cell become one suggested class in the shared review table. Pure and unit-tested;
 * the OCR itself is `lib/schedule/ocr.ts`.
 *
 *   photo ──straightened onto the grid (`rectify.ts`, from the four corners the student aligned)
 *         ──OCR──▶ words in grid px ──▶ (day, hour)
 *
 * A cell's words, in reading order, are its label; the subject comes from `matchTitle` (aliases,
 * codes, names, initials), the kind from the label, the time from the cell. A cell holding only a
 * kind ("Lab") or a room under a filled cell is the wrapped second line of a longer class, so it
 * joins the cell above and the class grows by an hour; so does the same label in the next hour,
 * and so does an empty cell tinted like the class above it (a printed two-hour block).
 */
import type { HHmm, Subject, TimetableSlot } from "@/lib/db/types";
import { guessKind, markExisting, matchTitle, sortRows, subjectPart, type ReviewRow, type RowSubject } from "./review";
import { normalizeLabel } from "./trace";

export interface OcrBox {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/** One word the OCR found, in grid px (the photo was straightened onto the grid first). */
export interface OcrWord {
  text: string;
  /** 0–100 */
  confidence: number;
  bbox: OcrBox;
}

export interface PhotoGrid {
  /** px width of the day columns area */
  width: number;
  /** px height of the hours area */
  height: number;
  /** column i is this day of the week (0 = Sunday) */
  days: number[];
  /** px per row (one hour) */
  rowH: number;
  /** minutes from midnight at the top of the grid */
  startMin: number;
}

/** A cell this much darker than blank paper is tinted (a class block)… */
const SHADE_STEP = 5;
/** …and one within this much of the class above is the same block. */
const SHADE_MATCH = 4;

/** Below this the OCR is mostly guessing at smudges. */
export const MIN_CONFIDENCE = 45;

const TIME_RE = /^\d{1,2}([:.]\d{2})?(\s?[ap]\.?m\.?)?$|^\d{1,2}[:.]\d{2}\s?[-–]\s?\d{1,2}[:.]\d{2}$/i;
const DAY_RE = /^(mon|tue|tues|wed|thu|thur|thurs|fri|sat|sun)(day|nesday|sday|rsday|urday)?\.?$/i;
const KIND_ONLY_RE = /^(lab|laboratory|practical|prac|tut|tutorial|lecture|lec|studio|seminar|workshop)s?$/i;
/** "LT-1", "B204", "R-12A", "Room 104" (the "Room" word is handled separately) */
const ROOM_RE = /^(?=.*\d)[A-Z]{1,3}-?\d{1,4}[A-Z]?$|^\d{2,4}[A-Z]?$/;

/** A word as the label wants it: no stray punctuation at its ends, no OCR quote marks. */
export function cleanWord(t: string): string {
  return t
    .replace(/[‘’“”"'`|_~]/g, "")
    .replace(/^[^\p{L}\p{N}&(]+|[^\p{L}\p{N})]+$/gu, "")
    .trim();
}

export interface PlacedWord {
  /** index in the OCR's word list */
  index: number;
  /** the review row it ended up in, or null (left out: off the grid, a time, a day name, a smudge) */
  rowId: string | null;
}

export interface PhotoReading {
  rows: ReviewRow[];
  words: PlacedWord[];
}

/** Split a label's trailing room off ("Data Structures LT-1" → room "LT-1"), keeping course codes that are the whole label. */
export function splitRoom(label: string): { label: string; room?: string } {
  const parts = label.split(/\s+/);
  if (parts.length < 2) return { label };
  const last = parts[parts.length - 1];
  const before = parts[parts.length - 2];
  if (/^room$/i.test(before) && parts.length > 2) return { label: parts.slice(0, -2).join(" "), room: last };
  if (ROOM_RE.test(last)) return { label: parts.slice(0, -1).join(" "), room: last };
  return { label };
}

const hhmm = (min: number): HHmm => {
  const m = Math.min(min, 23 * 60 + 59);
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}` as HHmm;
};

/** Words (in grid px) → suggested classes. */
export function readPhotoWords(
  words: OcrWord[],
  ctx: {
    grid: PhotoGrid;
    /** each cell's average shade, `[column][row]`, from the straightened photo (optional) */
    shades?: number[][];
    subjects: Subject[];
    slots: TimetableSlot[];
    makeId: () => string;
  },
): PhotoReading {
  const { grid } = ctx;
  const placed: PlacedWord[] = words.map((_, index) => ({ index, rowId: null }));
  const cols = grid.days.length;
  const rowsN = Math.round(grid.height / grid.rowH);
  if (cols === 0 || rowsN === 0 || grid.width <= 0) return { rows: [], words: placed };
  const colW = grid.width / cols;

  // ---- each readable word into its cell
  type Cell = { col: number; row: number; words: Array<{ index: number; text: string }> };
  const cells = new Map<string, Cell>();
  words.forEach((w, index) => {
    const text = cleanWord(w.text);
    if (!text || w.confidence < MIN_CONFIDENCE || !/[\p{L}\p{N}]/u.test(text)) return;
    if (TIME_RE.test(text) || DAY_RE.test(text)) return;
    const g = { x: (w.bbox.x0 + w.bbox.x1) / 2, y: (w.bbox.y0 + w.bbox.y1) / 2 };
    const col = Math.floor(g.x / colW);
    const row = Math.floor(g.y / grid.rowH);
    if (col < 0 || col >= cols || row < 0 || row >= rowsN) return;
    const key = `${col}:${row}`;
    const cell = cells.get(key) ?? { col, row, words: [] };
    cell.words.push({ index, text });
    cells.set(key, cell);
  });

  // ---- cells → classes, column by column, top to bottom
  type Run = { col: number; row: number; span: number; text: string; indices: number[] };
  const runs: Run[] = [];
  for (let col = 0; col < cols; col++) {
    let open: Run | null = null;
    for (let row = 0; row < rowsN; row++) {
      const cell = cells.get(`${col}:${row}`);
      if (!cell) {
        open = null;
        continue;
      }
      const text = cell.words.map((w) => w.text).join(" ");
      const indices = cell.words.map((w) => w.index);
      const tail = text.split(/\s+/);
      const continues =
        open &&
        open.row + open.span === row &&
        (normalizeLabel(text) === normalizeLabel(open.text) || // the same class printed in each hour
          tail.every((t) => KIND_ONLY_RE.test(t) || ROOM_RE.test(t) || /^room$/i.test(t))); // a wrapped "Lab" / room line
      if (open && continues) {
        if (normalizeLabel(text) !== normalizeLabel(open.text)) open.text = `${open.text} ${text}`;
        open.span++;
        open.indices.push(...indices);
      } else {
        open = { col, row, span: 1, text, indices };
        runs.push(open);
      }
    }
  }

  // a tinted block carries on through empty cells of the same tint
  const shades = ctx.shades;
  if (shades) {
    const all = shades.flat().sort((a, b) => a - b);
    const paper = all[Math.floor(all.length * 0.9)] ?? 255; // most cells are blank paper
    for (const run of runs) {
      const own = shades[run.col]?.[run.row];
      if (own === undefined || paper - own < SHADE_STEP) continue; // an untinted block: nothing to follow
      for (let r = run.row + run.span; r < rowsN; r++) {
        const s = shades[run.col]?.[r];
        if (cells.has(`${run.col}:${r}`) || s === undefined || paper - s < SHADE_STEP || Math.abs(s - own) > SHADE_MATCH) break;
        run.span++;
      }
    }
  }

  const rows: ReviewRow[] = [];
  for (const run of runs) {
    const { label, room } = splitRoom(run.text);
    // what's left must look like a name: two letters at least
    if ((label.match(/\p{L}/gu) ?? []).length < 2) continue;
    const matched = matchTitle(label, ctx.subjects);
    const start = grid.startMin + run.row * 60;
    const id = ctx.makeId();
    rows.push({
      id,
      type: "weekly",
      label,
      name: subjectPart(label),
      dayOfWeek: grid.days[run.col],
      start: hhmm(start),
      end: hhmm(start + run.span * 60),
      room,
      weekFilter: "all",
      kind: guessKind(label),
      subject: (matched?.subjectId ?? "") as RowSubject,
      matched,
      // read off a photo: ticked only when it names a subject (a smudge read as "Iil" shouldn't block confirming)
      include: !!matched,
      notes: matched ? [] : ["Couldn’t tell the subject: tick it and choose one"],
      cancels: [],
      moves: [],
    });
    for (const i of run.indices) placed[i].rowId = id;
  }
  markExisting(rows, ctx.slots);
  return { rows: sortRows(rows), words: placed };
}
