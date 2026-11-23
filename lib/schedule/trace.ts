import type { SlotKind, Subject } from "@/lib/db/types";
import { isConvexQuad, rectQuad, type Pt, type Quad } from "./homography";

/**
 * Trace mode helpers (blueprint §E3): the photo layer's transform and the
 * abbreviation memory ("DSA" → Data Structures, forever).
 */

/* ------------------------------------------------------------ photo layer */

/**
 * Where the timetable photo sits behind the grid (PLAN_V2 §3.6): its four corners (top-left,
 * top-right, bottom-right, bottom-left), so a photo taken at an angle can be pulled square onto
 * the grid. All lengths are fractions of the grid's width, so it survives a resize and a phone
 * vs. desktop. The photo is drawn onto the corners with a homography (`homography.ts`).
 */
export interface TraceTransform {
  corners: Quad;
  opacity: number;
}

/** Before stage 9 the photo was an axis-aligned box. Still read, as a rectangle. */
interface LegacyTrace {
  x: number;
  y: number;
  w: number;
  h: number;
  opacity?: number;
}

export const TRACE_MIN = 0.15;
export const TRACE_MAX = 5;
const REACH = 5;

export const traceKey = (semesterId: string) => `cadence:trace:${semesterId}`;

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
const isNum = (x: unknown): x is number => typeof x === "number" && Number.isFinite(x);

/**
 * Start by filling the grid's width, keeping proportions; a photo taller than the grid
 * (`maxHeight`, also a fraction of the grid width) is scaled down to fit inside it.
 */
export function fitTrace(aspect: number, maxHeight = Infinity, opacity = 0.45): TraceTransform {
  const a = clamp(Number.isFinite(aspect) && aspect > 0 ? aspect : 1, TRACE_MIN, TRACE_MAX);
  const w = a > maxHeight && maxHeight > 0 ? clamp(maxHeight / a, TRACE_MIN, 1) : 1;
  return { corners: rectQuad(w, clamp(a * w, TRACE_MIN, TRACE_MAX)), opacity };
}

/** The saved transform: four corners, or the old `{ x, y, w, h }` box as a rectangle. Anything odd → fitted. */
export function parseTrace(raw: string | null | undefined, aspect = 1): TraceTransform {
  const fallback = fitTrace(aspect);
  if (!raw) return fallback;
  try {
    const v = JSON.parse(raw) as Partial<TraceTransform & LegacyTrace>;
    const opacity = clamp(isNum(v.opacity) ? v.opacity : fallback.opacity, 0.1, 0.9);
    if (Array.isArray(v.corners)) {
      if (v.corners.length !== 4 || !v.corners.every((p) => p && isNum(p.x) && isNum(p.y))) return { ...fallback, opacity };
      const corners = v.corners.map((p) => ({ x: clamp(p.x, -REACH, REACH), y: clamp(p.y, -REACH, REACH) })) as Quad;
      return isConvexQuad(corners) ? { corners, opacity } : { ...fallback, opacity };
    }
    const w = clamp(isNum(v.w) ? v.w : 1, TRACE_MIN, TRACE_MAX);
    const box = rectQuad(w, clamp(isNum(v.h) ? v.h : w * aspect, TRACE_MIN, TRACE_MAX), clamp(isNum(v.x) ? v.x : 0, -REACH, REACH), clamp(isNum(v.y) ? v.y : 0, -REACH, REACH));
    return { corners: box, opacity };
  } catch {
    return fallback;
  }
}

/** The corners in grid px. */
export const cornersPx = (t: TraceTransform, gridWidth: number): Quad => t.corners.map((p) => ({ x: p.x * gridWidth, y: p.y * gridWidth })) as Quad;

/** Drag the whole photo by a pixel delta. */
export function panTrace(t: TraceTransform, dxPx: number, dyPx: number, gridWidth: number): TraceTransform {
  if (gridWidth <= 0) return t;
  const dx = dxPx / gridWidth;
  const dy = dyPx / gridWidth;
  return { ...t, corners: t.corners.map((p) => ({ x: clamp(p.x + dx, -REACH, REACH), y: clamp(p.y + dy, -REACH, REACH) })) as Quad };
}

/**
 * Put one corner (0 top-left … 3 bottom-left) at a grid-px point. Refused (the transform comes
 * back unchanged) when the photo would fold over itself.
 */
export function placeCorner(t: TraceTransform, i: number, pxX: number, pxY: number, gridWidth: number): TraceTransform {
  if (gridWidth <= 0 || i < 0 || i > 3) return t;
  const corners = [...t.corners] as Quad;
  corners[i] = { x: clamp(pxX / gridWidth, -REACH, REACH), y: clamp(pxY / gridWidth, -REACH, REACH) };
  return isConvexQuad(corners) ? { ...t, corners } : t;
}

/** Zoom about a point in grid px (the cursor), so the spot under it stays put. */
export function zoomTrace(t: TraceTransform, factor: number, pxX: number, pxY: number, gridWidth: number): TraceTransform {
  if (gridWidth <= 0) return t;
  const xs = t.corners.map((p) => p.x);
  const span = Math.max(...xs) - Math.min(...xs);
  const f = span > 0 ? clamp(span * factor, TRACE_MIN, TRACE_MAX) / span : factor;
  const fx = pxX / gridWidth;
  const fy = pxY / gridWidth;
  return { ...t, corners: t.corners.map((p) => ({ x: fx + (p.x - fx) * f, y: fy + (p.y - fy) * f })) as Quad };
}

/** The grid's lines, in px: `cols` columns across `width`, rows every `rowH` down `height`. */
export interface GridLines {
  width: number;
  height: number;
  cols: number;
  rowH: number;
}

/** The nearest grid intersection within `radius` px of a point, or null. */
export function snapPoint(p: Pt, g: GridLines, radius = SNAP_PX): Pt | null {
  if (g.cols <= 0 || g.width <= 0 || g.rowH <= 0) return null;
  const colW = g.width / g.cols;
  const x = clamp(Math.round(p.x / colW), 0, g.cols) * colW;
  const y = clamp(Math.round(p.y / g.rowH), 0, Math.round(g.height / g.rowH)) * g.rowH;
  return Math.hypot(p.x - x, p.y - y) <= radius ? { x, y } : null;
}

/** How far to move a whole photo so its corner closest to an intersection lands on it (or null). */
export function snapOffset(corners: Quad, g: GridLines, radius = SNAP_PX): Pt | null {
  let best: Pt | null = null;
  for (const c of corners) {
    const s = snapPoint(c, g, radius);
    if (!s) continue;
    const d = { x: s.x - c.x, y: s.y - c.y };
    if (!best || Math.hypot(d.x, d.y) < Math.hypot(best.x, best.y)) best = d;
  }
  return best;
}

/** A corner this close to a grid intersection is pulled onto it (PLAN_V2_MOTION §4). */
export const SNAP_PX = 12;

/* ----------------------------------------------------- abbreviation memory */

/** Lower-case letters and digits only: "DSA-L" → "dsal". */
export function normalizeLabel(s: string): string {
  return s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "");
}

const KIND_SUFFIXES: Array<{ re: RegExp; kind: SlotKind }> = [
  { re: /[\s\-_/.(]*(lab(?:oratory)?|practical|prac)\)?$/i, kind: "lab" },
  { re: /[\s\-_/.(]*(tut(?:orial)?)\)?$/i, kind: "tutorial" },
  { re: /[\s\-_/.(]*(studio)\)?$/i, kind: "studio" },
  { re: /[\s\-_/.(]*(lec(?:ture)?)\)?$/i, kind: "lecture" },
  { re: /[\s\-_/.(]+l\)?$/i, kind: "lab" }, // "DSA-L", "DSA L" (but not "ML": no separator)
  { re: /[\s\-_/.(]+t\)?$/i, kind: "tutorial" },
];

export interface ParsedLabel {
  /** the subject part, e.g. "DSA" */
  base: string;
  kind?: SlotKind;
  room?: string;
}

/** "DSA-L @ B204" → { base: "DSA", kind: "lab", room: "B204" } */
export function parseLabel(raw: string): ParsedLabel {
  let text = raw.trim();
  let room: string | undefined;
  const at = text.split(/\s@\s|\s*@\s*/);
  if (at.length > 1) {
    room = at.slice(1).join(" @ ").trim() || undefined;
    text = at[0].trim();
  }
  let kind: SlotKind | undefined;
  for (const { re, kind: k } of KIND_SUFFIXES) {
    const next = text.replace(re, "");
    if (next !== text && next.trim().length > 0) {
      text = next.trim();
      kind = k;
      break;
    }
  }
  return { base: text, kind, room };
}

const STOP = new Set(["and", "of", "the", "to", "in", "for", "a", "an", "&", "i", "ii", "iii"]);

function initials(name: string): string {
  return name
    .split(/[\s\-/,&]+/)
    .filter((w) => w && !STOP.has(w.toLowerCase()))
    .map((w) => w[0])
    .join("")
    .toLowerCase();
}

export interface SubjectMatch {
  subject: Subject;
  /** how sure we are: alias/code/exact = high, initials/prefix = medium */
  confidence: "high" | "medium";
}

/**
 * Best subject for a typed label. Order: learned alias → course code → exact name →
 * initials ("DSA" ← Data Structures and Algorithms) → name/word prefix. Returns
 * undefined when nothing fits, or when two subjects fit equally well (ask, don't guess).
 */
export function matchSubject(label: string, subjects: Subject[]): SubjectMatch | undefined {
  const base = normalizeLabel(parseLabel(label).base);
  if (base.length === 0) return undefined;

  const pick = (pred: (s: Subject) => boolean, confidence: SubjectMatch["confidence"]) => {
    const hits = subjects.filter(pred);
    return hits.length === 1 ? { subject: hits[0], confidence } : undefined;
  };
  const exactBy = (pred: (s: Subject) => boolean) => subjects.filter(pred);

  const alias = exactBy((s) => !!s.aliases?.includes(base));
  if (alias.length >= 1) return { subject: alias[0], confidence: "high" };

  return (
    pick((s) => !!s.code && normalizeLabel(s.code) === base, "high") ??
    pick((s) => normalizeLabel(s.name) === base, "high") ??
    (base.length >= 2 ? pick((s) => initials(s.name) === base, "medium") : undefined) ??
    (base.length >= 3 ? pick((s) => normalizeLabel(s.name).startsWith(base), "medium") : undefined) ??
    (base.length >= 3 ? pick((s) => s.name.toLowerCase().split(/\s+/).some((w) => normalizeLabel(w).startsWith(base)), "medium") : undefined)
  );
}

/** The alias to remember for a typed label (its subject part, normalised), if worth keeping. */
export function aliasFor(label: string): string | undefined {
  const base = normalizeLabel(parseLabel(label).base);
  return base.length >= 2 ? base : undefined;
}

/** Add an alias without duplicating it. */
export function withAlias(subject: Pick<Subject, "aliases">, alias: string): string[] {
  const set = new Set(subject.aliases ?? []);
  set.add(alias);
  return [...set];
}
