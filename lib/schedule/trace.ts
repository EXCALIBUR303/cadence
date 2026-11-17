import type { SlotKind, Subject } from "@/lib/db/types";

/**
 * Trace mode helpers (blueprint §E3): the photo layer's transform and the
 * abbreviation memory ("DSA" → Data Structures, forever).
 */

/* ------------------------------------------------------------ photo layer */

/**
 * Where the timetable photo sits behind the grid. All lengths are fractions of the
 * grid's width (so it survives a resize and a phone vs. desktop): the photo's top-left
 * is at (x, y) and it is w wide and h tall (independent, so a skewed photo can be
 * stretched to the grid).
 */
export interface TraceTransform {
  x: number;
  y: number;
  w: number;
  h: number;
  opacity: number;
}

export const TRACE_MIN = 0.15;
export const TRACE_MAX = 5;

export const traceKey = (semesterId: string) => `cadence:trace:${semesterId}`;

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

/**
 * Start by filling the grid's width, keeping proportions; a photo taller than the grid
 * (`maxHeight`, also a fraction of the grid width) is scaled down to fit inside it.
 */
export function fitTrace(aspect: number, maxHeight = Infinity): TraceTransform {
  const a = clamp(Number.isFinite(aspect) && aspect > 0 ? aspect : 1, TRACE_MIN, TRACE_MAX);
  const w = a > maxHeight && maxHeight > 0 ? clamp(maxHeight / a, TRACE_MIN, 1) : 1;
  return { x: 0, y: 0, w, h: clamp(a * w, TRACE_MIN, TRACE_MAX), opacity: 0.45 };
}

export function parseTrace(raw: string | null | undefined, aspect = 1): TraceTransform {
  const fallback = fitTrace(aspect);
  if (!raw) return fallback;
  try {
    const v = JSON.parse(raw) as Partial<TraceTransform>;
    const num = (x: unknown, d: number) => (typeof x === "number" && Number.isFinite(x) ? x : d);
    return {
      x: clamp(num(v.x, 0), -5, 5),
      y: clamp(num(v.y, 0), -5, 5),
      w: clamp(num(v.w, fallback.w), TRACE_MIN, TRACE_MAX),
      h: clamp(num(v.h, fallback.h), TRACE_MIN, TRACE_MAX),
      opacity: clamp(num(v.opacity, fallback.opacity), 0.1, 0.9),
    };
  } catch {
    return fallback;
  }
}

/** Drag the whole photo by a pixel delta. */
export function panTrace(t: TraceTransform, dxPx: number, dyPx: number, gridWidth: number): TraceTransform {
  if (gridWidth <= 0) return t;
  return { ...t, x: clamp(t.x + dxPx / gridWidth, -5, 5), y: clamp(t.y + dyPx / gridWidth, -5, 5) };
}

/**
 * Drag the bottom-right handle: the top-left stays put and the photo grows or shrinks.
 * With `keepAspect` the photo scales uniformly (by the larger of the two drags).
 */
export function resizeTrace(t: TraceTransform, dxPx: number, dyPx: number, gridWidth: number, keepAspect: boolean): TraceTransform {
  if (gridWidth <= 0) return t;
  let w = t.w + dxPx / gridWidth;
  let h = t.h + dyPx / gridWidth;
  if (keepAspect) {
    const k = Math.max(w / t.w, h / t.h);
    w = t.w * k;
    h = t.h * k;
  }
  return { ...t, w: clamp(w, TRACE_MIN, TRACE_MAX), h: clamp(h, TRACE_MIN, TRACE_MAX) };
}

/** Zoom about a point in grid px (the cursor), so the spot under it stays put. */
export function zoomTrace(t: TraceTransform, factor: number, pxX: number, pxY: number, gridWidth: number): TraceTransform {
  if (gridWidth <= 0) return t;
  const f = clamp(t.w * factor, TRACE_MIN, TRACE_MAX) / t.w;
  const fx = pxX / gridWidth;
  const fy = pxY / gridWidth;
  return {
    ...t,
    w: t.w * f,
    h: clamp(t.h * f, TRACE_MIN, TRACE_MAX),
    x: fx - (fx - t.x) * f,
    y: fy - (fy - t.y) * f,
  };
}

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
