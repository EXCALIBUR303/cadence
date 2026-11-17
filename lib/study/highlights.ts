import type { HighlightRect } from "@/lib/db/types";

/**
 * Highlights are stored in PDF space (points at scale 1, origin top-left of the page)
 * so they survive any zoom or pane width. Pure, unit-tested.
 */

export const HIGHLIGHT_COLORS = ["hl-yellow", "hl-green", "hl-blue", "hl-pink"] as const;
export type HighlightColor = (typeof HIGHLIGHT_COLORS)[number];
export const HIGHLIGHT_LABEL: Record<HighlightColor, string> = {
  "hl-yellow": "Yellow",
  "hl-green": "Green",
  "hl-blue": "Blue",
  "hl-pink": "Pink",
};

export function isHighlightColor(v: string): v is HighlightColor {
  return (HIGHLIGHT_COLORS as readonly string[]).includes(v);
}

/** Client rects of a selection → PDF-space rects relative to one page box. */
export function toPdfRects(
  clientRects: Array<{ left: number; top: number; width: number; height: number }>,
  pageBox: { left: number; top: number; width: number; height: number },
  scale: number,
): HighlightRect[] {
  const out: HighlightRect[] = [];
  for (const r of clientRects) {
    if (r.width < 1 || r.height < 1) continue;
    // clip to the page
    const left = Math.max(r.left, pageBox.left);
    const top = Math.max(r.top, pageBox.top);
    const right = Math.min(r.left + r.width, pageBox.left + pageBox.width);
    const bottom = Math.min(r.top + r.height, pageBox.top + pageBox.height);
    if (right - left < 1 || bottom - top < 1) continue;
    out.push({
      x: round((left - pageBox.left) / scale),
      y: round((top - pageBox.top) / scale),
      w: round((right - left) / scale),
      h: round((bottom - top) / scale),
    });
  }
  return mergeRects(out);
}

const round = (n: number) => Math.round(n * 100) / 100;

/**
 * Selections produce one rect per text span; merge the ones on the same line that
 * touch or overlap so a highlight paints as clean bars.
 */
export function mergeRects(rects: HighlightRect[]): HighlightRect[] {
  const sorted = [...rects].sort((a, b) => a.y - b.y || a.x - b.x);
  const out: HighlightRect[] = [];
  for (const r of sorted) {
    const last = out[out.length - 1];
    const sameLine = last && Math.abs(last.y - r.y) < Math.min(last.h, r.h) * 0.5 && Math.abs(last.h - r.h) < Math.max(last.h, r.h) * 0.5;
    if (last && sameLine && r.x <= last.x + last.w + 2) {
      const right = Math.max(last.x + last.w, r.x + r.w);
      const top = Math.min(last.y, r.y);
      const bottom = Math.max(last.y + last.h, r.y + r.h);
      last.x = Math.min(last.x, r.x);
      last.w = round(right - last.x);
      last.y = top;
      last.h = round(bottom - top);
    } else {
      out.push({ ...r });
    }
  }
  return out;
}
