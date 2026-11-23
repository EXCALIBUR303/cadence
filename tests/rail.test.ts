import { describe, expect, it } from "vitest";
import { CAPTION_H, CELL_GAP, THUMB_W, railLayout, railScrollFor, railWindow, thumbOrder } from "@/lib/study/rail";

const letter = { width: 612, height: 792 };
const landscape = { width: 792, height: 612 };

describe("rail layout", () => {
  it("keeps each page's proportions at the thumbnail width, with its caption under it", () => {
    const l = railLayout([letter, landscape, letter], 70, 24);
    expect(l.thumbs).toEqual([Math.round((THUMB_W * 792) / 612), Math.round((THUMB_W * 612) / 792), Math.round((THUMB_W * 792) / 612)]);
    expect(l.tops[0]).toBe(70);
    expect(l.tops[1]).toBe(70 + l.thumbs[0] + CAPTION_H + CELL_GAP);
    expect(l.total).toBe(l.tops[2] + l.thumbs[2] + CAPTION_H + 24);
    expect(railLayout([], 10, 5).total).toBe(15);
  });

  it("mounts only the cells near the visible ones, at any scroll position in a 100-page PDF", () => {
    const l = railLayout(Array.from({ length: 100 }, () => letter), 0);
    const cell = l.tops[1] - l.tops[0];
    expect(railWindow(l, 0, 600, 0)).toEqual({ from: 1, to: Math.ceil(600 / cell) });
    const mid = railWindow(l, cell * 50, 600, 4);
    expect(mid.from).toBe(51 - 4);
    expect(mid.to - mid.from).toBeLessThan(20);
    expect(railWindow(l, l.total, 600, 4).to).toBe(100);
    expect(railWindow(railLayout([], 0), 0, 600)).toEqual({ from: 1, to: 0 });
  });

  it("scrolls only when the page is out of view, and then puts it a third of the way down", () => {
    const l = railLayout(Array.from({ length: 100 }, () => letter), 0);
    expect(railScrollFor(l, 2, 0, 800)).toBe(0); // already in view
    const top = railScrollFor(l, 80, 0, 800);
    expect(top).toBeCloseTo(l.tops[79] - 800 / 3, 5);
    expect(railScrollFor(l, 100, 0, 800)).toBe(l.total - 800); // never past the end
    expect(railScrollFor(l, 1, 5000, 800)).toBe(0);
  });
});

describe("thumbnail order", () => {
  it("draws the cells on screen first, then outwards from the reading page, skipping drawn ones", () => {
    expect(thumbOrder(10, { from: 4, to: 6 }, 8, new Set([5]))).toEqual([4, 6, 8, 9, 7, 10, 3, 2, 1]);
    expect(thumbOrder(3, { from: 1, to: 3 }, 1, new Set([1, 2, 3]))).toEqual([]);
  });
});
