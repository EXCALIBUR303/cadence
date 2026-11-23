import type { PageSize } from "./pages";

/**
 * The thumbnail rail (PLAN_V2 §3.5): a virtualised column of page thumbnails beside the PDF.
 * Pure geometry, unit-tested; the component lives in components/study/thumb-rail.tsx.
 */

/** thumbnail width in CSS px (plan: "about 120 px wide") */
export const THUMB_W = 112;
/** the rail's width: the thumbnail plus its padding */
export const RAIL_W = THUMB_W + 32;
/** room under each thumbnail for its page number */
export const CAPTION_H = 22;
/** space between one cell and the next */
export const CELL_GAP = 10;

export interface RailLayout {
  /** top of each cell (thumbnail + caption), index 0 = page 1 */
  tops: number[];
  /** thumbnail height of each page (the caption sits under it) */
  thumbs: number[];
  total: number;
}

/** Cells of every page: each thumbnail keeps its page's proportions at `THUMB_W`, then its caption. */
export function railLayout(sizes: PageSize[], padTop: number, padBottom = 24): RailLayout {
  const tops: number[] = [];
  const thumbs: number[] = [];
  let y = padTop;
  for (const s of sizes) {
    const h = Math.round((THUMB_W * s.height) / Math.max(1, s.width));
    tops.push(y);
    thumbs.push(h);
    y += h + CAPTION_H + CELL_GAP;
  }
  return { tops, thumbs, total: sizes.length ? y - CELL_GAP + padBottom : padTop + padBottom };
}

const cellBottom = (l: RailLayout, i: number) => l.tops[i] + l.thumbs[i] + CAPTION_H;

/** Pages (1-based, inclusive) to keep mounted for a scroll position, with `overscan` cells either side. */
export function railWindow(l: RailLayout, scrollTop: number, height: number, overscan = 4): { from: number; to: number } {
  const n = l.tops.length;
  if (n === 0) return { from: 1, to: 0 };
  // first cell whose bottom is below the top edge (binary search)
  let lo = 0;
  let hi = n - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (cellBottom(l, mid) < scrollTop) lo = mid + 1;
    else hi = mid;
  }
  let last = lo;
  while (last + 1 < n && l.tops[last + 1] < scrollTop + height) last++;
  return { from: Math.max(1, lo + 1 - overscan), to: Math.min(n, last + 1 + overscan) };
}

/**
 * Where to scroll the rail so `page` is in view: unchanged when it already is (with `margin`
 * to spare), otherwise the page a third of the way down.
 */
export function railScrollFor(l: RailLayout, page: number, scrollTop: number, height: number, margin = 24): number {
  const i = Math.min(l.tops.length, Math.max(1, page)) - 1;
  if (i < 0) return scrollTop;
  const top = l.tops[i];
  const bottom = cellBottom(l, i);
  if (top >= scrollTop + margin && bottom <= scrollTop + height - margin) return scrollTop;
  return Math.max(0, Math.min(l.total - height, top - height / 3));
}

/**
 * The order thumbnails are drawn in: the ones on screen first (top to bottom), then outwards
 * from the reading page, nearest first. Pages already drawn are skipped.
 */
export function thumbOrder(pageCount: number, visible: { from: number; to: number }, reading: number, done: ReadonlySet<number>): number[] {
  const out: number[] = [];
  const seen = new Set<number>();
  const add = (p: number) => {
    if (p < 1 || p > pageCount || seen.has(p) || done.has(p)) return;
    seen.add(p);
    out.push(p);
  };
  for (let p = visible.from; p <= visible.to; p++) add(p);
  for (let d = 0; d < pageCount; d++) {
    add(reading + d);
    add(reading - d);
  }
  return out;
}
