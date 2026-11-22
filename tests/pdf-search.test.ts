import { describe, expect, it } from "vitest";
import {
  buildPageText,
  findInPage,
  foldQuery,
  orderMatches,
  pickStart,
  scanOrder,
  stepMatch,
  type PageMatch,
  type TextItemLite,
} from "@/lib/study/pdf-search";

const item = (str: string, hasEOL = false, top = 0): TextItemLite => ({ str, hasEOL, top });
const find = (items: TextItemLite[], q: string) => findInPage(buildPageText(1, items), foldQuery(q));

describe("folding", () => {
  it("ignores case and accents, and expands ligatures", () => {
    expect(foldQuery("Énergie LIBRE")).toBe("energie libre");
    expect(foldQuery("ﬁnal")).toBe("final");
    expect(foldQuery("  two   words ")).toBe("two words");
    expect(foldQuery("   ")).toBe("");
  });

  it("finds accented page text with a plain query and the other way round", () => {
    expect(find([item("La théorie de Clausius")], "theorie")).toHaveLength(1);
    expect(find([item("the theorie of")], "THÉORIE")).toHaveLength(1);
  });
});

describe("page text", () => {
  it("joins a phrase that spans two spans, and maps it back to both", () => {
    const items = [item("Maxwell's de", false, 100), item("mon sorts molecules", false, 100)];
    const [m] = find(items, "demon sorts");
    expect(m.parts).toEqual([
      { item: 0, from: 10, to: 12 },
      { item: 1, from: 0, to: 9 },
    ]);
    expect(m.top).toBe(100);
  });

  it("reads a line end as a space, but joins a word hyphenated across lines", () => {
    const items = [item("increase of entro-", true, 10), item("py over time", true, 30)];
    expect(find(items, "entropy over")).toHaveLength(1);
    expect(find(items, "of entro")).toHaveLength(1);
    const lines = [item("the first line", true), item("second line", false)];
    expect(find(lines, "line second")).toHaveLength(1);
    // the hyphen is not painted: the match covers "entro" and "py"
    const [m] = find(items, "entropy");
    expect(m.parts).toEqual([
      { item: 0, from: 12, to: 17 },
      { item: 1, from: 0, to: 2 },
    ]);
  });

  it("keeps a hyphen that isn't a line-end break", () => {
    expect(find([item("a well-known result")], "well-known")).toHaveLength(1);
    expect(find([item("minus -", true), item("five", false)], "- five")).toHaveLength(1);
  });

  it("collapses runs of spaces, including space items between words", () => {
    const items = [item("Carnot"), item(" "), item("  efficiency")];
    expect(find(items, "carnot efficiency")).toHaveLength(1);
  });

  it("counts non-overlapping matches, in reading order", () => {
    const ms = find([item("aaaa aa")], "aa");
    expect(ms.map((m) => m.start)).toEqual([0, 2, 5]);
  });

  it("maps a ligature back to the one glyph it came from", () => {
    const [m] = find([item("the ﬁnal word")], "final");
    expect(m.parts).toEqual([{ item: 0, from: 4, to: 8 }]);
  });

  it("finds nothing for an empty query", () => {
    expect(find([item("anything")], "")).toEqual([]);
  });
});

describe("moving through matches", () => {
  const m = (n: number): PageMatch[] => Array.from({ length: n }, (_, i) => ({ start: i, end: i + 1, parts: [], top: 0 }));

  it("orders matches by page, then position", () => {
    const by = new Map([
      [9, m(1)],
      [2, m(2)],
    ]);
    expect(orderMatches(by)).toEqual([
      { page: 2, n: 0 },
      { page: 2, n: 1 },
      { page: 9, n: 0 },
    ]);
  });

  it("starts at the first match at or after the reading page, and waits for unread pages before it", () => {
    const by = new Map([
      [3, m(1)],
      [8, m(2)],
    ]);
    expect(pickStart(by, new Set([5, 6, 7, 8]), 10, 5)).toEqual({ page: 8, n: 0 });
    expect(pickStart(by, new Set([5, 7, 8]), 10, 5)).toBe("pending");
    // nothing after page 8: wraps to the start once every page is read
    expect(pickStart(new Map([[3, m(1)]]), new Set([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]), 10, 5)).toEqual({ page: 3, n: 0 });
    expect(pickStart(new Map(), new Set([1, 2, 3]), 3, 2)).toBeNull();
  });

  it("steps forward and back, wrapping at the ends", () => {
    const list = orderMatches(
      new Map([
        [1, m(1)],
        [4, m(2)],
      ]),
    );
    expect(stepMatch(list, { page: 4, n: 1 }, 1)).toEqual({ page: 1, n: 0 });
    expect(stepMatch(list, { page: 1, n: 0 }, -1)).toEqual({ page: 4, n: 1 });
    expect(stepMatch(list, { page: 1, n: 0 }, 1)).toEqual({ page: 4, n: 0 });
    expect(stepMatch([], null, 1)).toBeNull();
  });
});

describe("scan order", () => {
  it("reads from the current page forward, wrapping, in chunks", () => {
    expect(scanOrder(25, 20)).toEqual([
      [20, 21, 22, 23, 24, 25, 1, 2, 3, 4],
      [5, 6, 7, 8, 9, 10, 11, 12, 13, 14],
      [15, 16, 17, 18, 19],
    ]);
    expect(scanOrder(3, 99)).toEqual([[3, 1, 2]]);
    expect(scanOrder(0, 1)).toEqual([]);
  });
});
