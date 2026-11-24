/**
 * The Blueprint's drawing (docs/v3/ARCHITECTURE.md §5.3): a sheet of drafting paper that traces
 * the dashboard's own layout. Everything is in sheet units (px on the 1:1 stage), so the outlines,
 * the live preview blocks and the dimension lines share one coordinate system and cannot drift
 * apart. Pure data: tests/blueprint-sheet.test.ts checks the layout.
 */
export type BlockKind = "header" | "dial" | "exam" | "ribbon" | "row";

export type Block = {
  id: string;
  kind: BlockKind;
  x: number;
  y: number;
  w: number;
  h: number;
  /** corner radius of the outline: a number, or "circle" (the dial) */
  round: number | "circle";
  /** what hovering (or, in reduced motion, reading) this block tells you */
  note?: { title: string; body: string };
};

export type Dim = { id: string; x1: number; y1: number; x2: number; y2: number; label: string };

export type SheetConfig = {
  id: "desktop" | "phone";
  w: number;
  h: number;
  /** grid cell sizes: every block edge sits on the minor grid */
  minor: number;
  major: number;
  blocks: Block[];
  dims: Dim[];
  titleBlock?: { x: number; y: number; w: number; h: number };
  compass?: { x: number; y: number; size: number };
  /** the phone shows at most three annotations */
  maxAnnotations: number;
};

const N = {
  header: { title: "Header", body: "What is happening now, and search, one tap away." },
  dial: { title: "The dial", body: "Your day as a 24-hour clock: classes, deadlines and the sun." },
  exam: { title: "Next exam", body: "How long is left, and how much of it you have revised." },
  ribbon: { title: "The ribbon", body: "Today's classes in order, with deadlines as diamonds." },
  rows: { title: "The register", body: "Each subject on one row, with what comes next." },
};

export const DESKTOP: SheetConfig = {
  id: "desktop",
  w: 1240,
  h: 720,
  minor: 8,
  major: 40,
  maxAnnotations: 5,
  blocks: [
    { id: "header", kind: "header", x: 0, y: 0, w: 1240, h: 56, round: 8, note: N.header },
    { id: "exam", kind: "exam", x: 0, y: 88, w: 384, h: 184, round: 12, note: N.exam },
    { id: "row-0", kind: "row", x: 400, y: 88, w: 384, h: 64, round: 12, note: N.rows },
    { id: "row-1", kind: "row", x: 400, y: 160, w: 384, h: 64, round: 12 },
    { id: "row-2", kind: "row", x: 400, y: 232, w: 384, h: 64, round: 12 },
    { id: "row-3", kind: "row", x: 400, y: 304, w: 384, h: 64, round: 12 },
    { id: "dial", kind: "dial", x: 832, y: 88, w: 400, h: 400, round: "circle", note: N.dial },
    { id: "ribbon", kind: "ribbon", x: 0, y: 400, w: 800, h: 136, round: 12, note: N.ribbon },
  ],
  dims: [
    { id: "dim-width", x1: 0, y1: 712, x2: 1240, y2: 712, label: "1240" },
    { id: "dim-day", x1: 832, y1: 504, x2: 1232, y2: 504, label: "24 h" },
    { id: "dim-hours", x1: 0, y1: 552, x2: 800, y2: 552, label: "08–20" },
  ],
  titleBlock: { x: 832, y: 600, w: 400, h: 96 },
  compass: { x: 0, y: 568, size: 120 },
};

export const PHONE: SheetConfig = {
  id: "phone",
  w: 348,
  h: 750,
  minor: 6,
  major: 30,
  maxAnnotations: 3,
  blocks: [
    { id: "header", kind: "header", x: 0, y: 0, w: 348, h: 48, round: 6, note: N.header },
    { id: "dial", kind: "dial", x: 0, y: 66, w: 348, h: 348, round: "circle", note: N.dial },
    { id: "exam", kind: "exam", x: 0, y: 432, w: 348, h: 108, round: 12, note: N.exam },
    { id: "ribbon", kind: "ribbon", x: 0, y: 552, w: 348, h: 72, round: 12 },
    { id: "row-0", kind: "row", x: 0, y: 636, w: 348, h: 30, round: 8 },
    { id: "row-1", kind: "row", x: 0, y: 672, w: 348, h: 30, round: 8 },
    { id: "row-2", kind: "row", x: 0, y: 708, w: 348, h: 30, round: 8 },
  ],
  dims: [{ id: "dim-hours", x1: 0, y1: 744, x2: 348, y2: 744, label: "08–20" }],
};

export const SHEETS = { desktop: DESKTOP, phone: PHONE } as const;

/** Do two blocks share any area? (touching edges do not count) */
export function overlaps(a: Block, b: Block): boolean {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
}

/** Problems with a sheet's layout, as sentences; none means it is sound. */
export function sheetProblems(c: SheetConfig): string[] {
  const out: string[] = [];
  for (const b of c.blocks) {
    if (b.x < 0 || b.y < 0 || b.x + b.w > c.w || b.y + b.h > c.h) out.push(`${c.id}: ${b.id} leaves the sheet`);
    for (const v of [b.x, b.y, b.w, b.h]) if (v % c.minor !== 0) out.push(`${c.id}: ${b.id} is off the ${c.minor}-unit grid`);
    if (b.kind === "dial" && b.w !== b.h) out.push(`${c.id}: the dial must be square`);
  }
  for (let i = 0; i < c.blocks.length; i++) for (let j = i + 1; j < c.blocks.length; j++) if (overlaps(c.blocks[i], c.blocks[j])) out.push(`${c.id}: ${c.blocks[i].id} overlaps ${c.blocks[j].id}`);
  if (c.blocks.filter((b) => b.note).length > c.maxAnnotations) out.push(`${c.id}: more than ${c.maxAnnotations} annotations`);
  for (const d of c.dims) if (d.x1 < 0 || d.x2 > c.w || d.y1 < 0 || d.y2 > c.h) out.push(`${c.id}: ${d.id} leaves the sheet`);
  if (c.titleBlock) {
    const t = c.titleBlock;
    if (t.x + t.w > c.w || t.y + t.h > c.h) out.push(`${c.id}: the title block leaves the sheet`);
    for (const b of c.blocks) if (overlaps({ ...b }, { id: "title", kind: "row", round: 0, ...t })) out.push(`${c.id}: the title block overlaps ${b.id}`);
  }
  if (c.compass) {
    const k = c.compass;
    for (const b of c.blocks) if (overlaps(b, { id: "compass", kind: "row", round: 0, x: k.x, y: k.y, w: k.size, h: k.size })) out.push(`${c.id}: the compass overlaps ${b.id}`);
  }
  return out;
}
