/**
 * Geometry for the virtualized PDF column. Pages are stacked vertically with a fixed
 * gap; only pages near the viewport get a canvas. Pure, unit-tested.
 */

export interface PageSize {
  /** PDF points at scale 1 */
  width: number;
  height: number;
}

export interface ColumnLayout {
  /** CSS px top of each page (index 0 = page 1) */
  tops: number[];
  /** CSS px height of each page */
  heights: number[];
  /** CSS px width of each page */
  widths: number[];
  /** CSS px total scroll height */
  total: number;
  /** scale from PDF points to CSS px, per page */
  scales: number[];
}

export const PAGE_GAP = 16;

/**
 * Lay pages out at fit-width × zoom. Every page gets the same CSS width (pages of
 * odd sizes scale to the column), so `scales[i]` differs per page.
 */
export function layoutColumn(sizes: PageSize[], columnWidth: number, zoom = 1, padTop = 0, padBottom = 0): ColumnLayout {
  const target = Math.max(120, columnWidth * zoom);
  const tops: number[] = [];
  const heights: number[] = [];
  const widths: number[] = [];
  const scales: number[] = [];
  let y = padTop;
  for (const s of sizes) {
    const scale = target / s.width;
    const h = Math.round(s.height * scale);
    tops.push(y);
    heights.push(h);
    widths.push(Math.round(target));
    scales.push(scale);
    y += h + PAGE_GAP;
  }
  const total = sizes.length ? y - PAGE_GAP + padBottom : padTop + padBottom;
  return { tops, heights, widths, scales, total };
}

/** Index of the first page whose bottom is below `y` (binary search). */
function firstBelow(layout: ColumnLayout, y: number): number {
  let lo = 0;
  let hi = layout.tops.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (layout.tops[mid] + layout.heights[mid] < y) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

/**
 * The "current" page (1-based): the page under a reading line 30% down the viewport.
 * That matches what a reader perceives as "the page I'm on" better than the top edge.
 */
export function currentPage(layout: ColumnLayout, scrollTop: number, viewportHeight: number): number {
  if (layout.tops.length === 0) return 1;
  const line = scrollTop + viewportHeight * 0.3;
  const i = firstBelow(layout, line);
  // in the gap above page i? then we're still on the previous one
  if (i > 0 && line < layout.tops[i]) return i;
  return i + 1;
}

/** Pages (1-based, inclusive) to keep mounted: the visible ones plus `overscan` viewports each way. */
export function renderWindow(
  layout: ColumnLayout,
  scrollTop: number,
  viewportHeight: number,
  overscan = 1,
): { from: number; to: number } {
  const n = layout.tops.length;
  if (n === 0) return { from: 1, to: 0 };
  const top = scrollTop - viewportHeight * overscan;
  const bottom = scrollTop + viewportHeight * (1 + overscan);
  const from = firstBelow(layout, top);
  let to = from;
  while (to < n - 1 && layout.tops[to + 1] < bottom) to++;
  return { from: from + 1, to: to + 1 };
}

/** Pages actually on screen (1-based), for "pages viewed" in a study session. */
export function visiblePages(layout: ColumnLayout, scrollTop: number, viewportHeight: number): number[] {
  const w = renderWindow(layout, scrollTop, viewportHeight, 0);
  const out: number[] = [];
  for (let p = w.from; p <= w.to; p++) out.push(p);
  return out;
}

/** Scroll position that puts `page` (1-based) at the top, `offset` CSS px into it, minus a margin. */
export function scrollTopFor(layout: ColumnLayout, page: number, offset = 0, margin = 0): number {
  const i = clampPage(page, layout.tops.length) - 1;
  if (i < 0) return 0;
  return Math.max(0, layout.tops[i] + offset - margin);
}

/** Where we are, resolution-independent: page + fraction into it. Used to keep place across resizes. */
export function anchorAt(layout: ColumnLayout, scrollTop: number): { page: number; fraction: number } {
  if (layout.tops.length === 0) return { page: 1, fraction: 0 };
  const i = firstBelow(layout, scrollTop);
  const fraction = Math.min(1, Math.max(0, (scrollTop - layout.tops[i]) / Math.max(1, layout.heights[i])));
  return { page: i + 1, fraction };
}

export function scrollTopForAnchor(layout: ColumnLayout, anchor: { page: number; fraction: number }): number {
  const i = clampPage(anchor.page, layout.tops.length) - 1;
  if (i < 0) return 0;
  return Math.max(0, layout.tops[i] + anchor.fraction * layout.heights[i]);
}

export function clampPage(page: number, pageCount: number): number {
  if (pageCount <= 0) return 0;
  if (!Number.isFinite(page)) return 1;
  return Math.min(pageCount, Math.max(1, Math.round(page)));
}

/** Canvas backing-store scale: device pixels, capped so a 4K screen doesn't allocate 8× canvases. */
export function canvasScale(devicePixelRatio: number): number {
  return Math.min(2, Math.max(1, devicePixelRatio || 1));
}
