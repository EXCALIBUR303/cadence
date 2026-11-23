import { describe, expect, it } from "vitest";
import { ANCHOR_TRIGGER, anchoredPages, quoteText, resolveAnchorTrigger } from "@/lib/study/anchors";
import {
  IDLE,
  formatTimer,
  isFocusing,
  pause,
  remainingMs,
  resume,
  startFocus,
  stop,
  tick,
} from "@/lib/study/focus-timer";
import { mergeRects, toPdfRects } from "@/lib/study/highlights";
import { DEFAULT_STUDY_PREFS, DRAWER_DEFAULT, DRAWER_MAX, DRAWER_MIN, clampDrawer, editorHost, nextLayout, parseStudyPrefs, snapSplit, stepZoom } from "@/lib/study/layout";
import {
  PAGE_GAP,
  anchorAt,
  canvasScale,
  clampPage,
  currentPage,
  layoutColumn,
  renderWindow,
  scrollTopFor,
  scrollTopForAnchor,
  visiblePages,
} from "@/lib/study/pages";

const letter = { width: 612, height: 792 };

describe("split snapping", () => {
  it("snaps near 50/60/70 and leaves other positions alone", () => {
    expect(snapSplit(58)).toBe(60);
    expect(snapSplit(53.9)).toBe(50);
    expect(snapSplit(67)).toBe(70);
    expect(snapSplit(55)).toBe(55);
  });
  it("clamps to the allowed range", () => {
    expect(snapSplit(5)).toBe(30);
    expect(snapSplit(99)).toBe(75);
  });
  it("cycles layouts Split → PDF → Notes → Split", () => {
    expect(nextLayout("split")).toBe("pdf");
    expect(nextLayout("pdf")).toBe("notes");
    expect(nextLayout("notes")).toBe("split");
  });
  it("parses stored prefs defensively", () => {
    expect(parseStudyPrefs(null)).toEqual(DEFAULT_STUDY_PREFS);
    expect(parseStudyPrefs("{nope")).toEqual(DEFAULT_STUDY_PREFS);
    // prefs stored before stage 6 have no drawer width: they get the default
    expect(parseStudyPrefs(JSON.stringify({ split: 50, layout: "notes", zoom: 1.3 }))).toEqual({ split: 50, layout: "notes", zoom: 1.3, drawer: DRAWER_DEFAULT, rail: false });
    // the thumbnail rail (stage 8) is hidden unless it was explicitly left open
    expect(parseStudyPrefs(JSON.stringify({ rail: true })).rail).toBe(true);
    expect(parseStudyPrefs(JSON.stringify({ rail: "yes" })).rail).toBe(false);
    expect(parseStudyPrefs(JSON.stringify({ split: 3, layout: "wide", zoom: 40 }))).toEqual(DEFAULT_STUDY_PREFS);
    expect(parseStudyPrefs(JSON.stringify({ split: 60, layout: "pdf", zoom: 1, drawer: 512 })).drawer).toBe(512);
    expect(parseStudyPrefs(JSON.stringify({ drawer: 5000 })).drawer).toBe(DRAWER_MAX);
    expect(parseStudyPrefs(JSON.stringify({ drawer: "wide" })).drawer).toBe(DRAWER_DEFAULT);
  });
  it("clamps the drawer to its range and to 60% of the window", () => {
    expect(clampDrawer(100)).toBe(DRAWER_MIN);
    expect(clampDrawer(9999)).toBe(DRAWER_MAX);
    expect(clampDrawer(500.4)).toBe(500);
    expect(clampDrawer(700, 1000)).toBe(600); // 60% of a 1000 px window
    expect(clampDrawer(700, 400)).toBe(DRAWER_MIN); // a tiny window still gets a usable drawer
  });
  it("keeps one notes editor: pane in split and notes only, drawer (or nowhere) in PDF only", () => {
    expect(editorHost("split", false)).toBe("panel");
    expect(editorHost("split", true)).toBe("panel"); // a stale open flag never makes a second one
    expect(editorHost("notes", true)).toBe("panel");
    expect(editorHost("pdf", true)).toBe("drawer");
    expect(editorHost("pdf", false)).toBeNull();
  });
  it("steps zoom along the grid, off-grid values join it", () => {
    expect(stepZoom(1, 1)).toBe(1.15);
    expect(stepZoom(1, -1)).toBe(0.9);
    expect(stepZoom(2, 1)).toBe(2);
    expect(stepZoom(1.05, 1)).toBe(1.15);
    expect(stepZoom(1.05, -1)).toBe(1);
  });
});

describe("virtualized page column", () => {
  const sizes = Array.from({ length: 100 }, () => letter);
  const col = layoutColumn(sizes, 612, 1, 56, 40);

  it("stacks pages with a gap and padding", () => {
    expect(col.tops[0]).toBe(56);
    expect(col.heights[0]).toBe(792);
    expect(col.tops[1]).toBe(56 + 792 + PAGE_GAP);
    expect(col.total).toBe(56 + 100 * 792 + 99 * PAGE_GAP + 40);
  });

  it("scales every page to the column width", () => {
    const mixed = layoutColumn([letter, { width: 306, height: 396 }], 918);
    expect(mixed.widths).toEqual([918, 918]);
    expect(mixed.scales[0]).toBeCloseTo(1.5);
    expect(mixed.scales[1]).toBeCloseTo(3);
    expect(mixed.heights[1]).toBe(1188);
  });

  it("finds the page under the reading line", () => {
    expect(currentPage(col, 0, 800)).toBe(1);
    expect(currentPage(col, scrollTopFor(col, 37), 800)).toBe(37);
    expect(currentPage(col, col.total, 800)).toBe(100);
  });

  it("keeps only a small window of pages mounted", () => {
    const w = renderWindow(col, scrollTopFor(col, 50), 800, 1);
    expect(w.from).toBeGreaterThanOrEqual(48);
    expect(w.to).toBeLessThanOrEqual(53);
    expect(w.to - w.from).toBeLessThan(6);
    expect(renderWindow(col, 0, 800, 1).from).toBe(1);
  });

  it("reports visible pages for the session log", () => {
    expect(visiblePages(col, scrollTopFor(col, 10), 800)).toEqual([10]);
    expect(visiblePages(col, scrollTopFor(col, 10, 400), 800)).toEqual([10, 11]);
  });

  it("keeps the reader's place across a resize", () => {
    const top = scrollTopFor(col, 37, 200);
    const anchor = anchorAt(col, top);
    expect(anchor.page).toBe(37);
    const wider = layoutColumn(sizes, 918, 1, 56, 40);
    const next = scrollTopForAnchor(wider, anchor);
    expect(anchorAt(wider, next).page).toBe(37);
    expect(anchorAt(wider, next).fraction).toBeCloseTo(anchor.fraction, 5);
  });

  it("clamps pages and canvas scale", () => {
    expect(clampPage(0, 10)).toBe(1);
    expect(clampPage(37.4, 10)).toBe(10);
    expect(clampPage(NaN, 10)).toBe(1);
    expect(clampPage(3, 0)).toBe(0);
    expect(canvasScale(3)).toBe(2);
    expect(canvasScale(0)).toBe(1);
  });
});

describe("focus timer", () => {
  const t0 = 1_000_000;
  it("runs 25 minutes, then a 5 minute break, then idles", () => {
    let t = startFocus(IDLE, t0);
    expect(isFocusing(t)).toBe(true);
    expect(formatTimer(remainingMs(t, t0))).toBe("25:00");
    t = tick(t, t0 + 25 * 60_000);
    expect(t.phase).toBe("break");
    expect(t.blocks).toBe(1);
    expect(isFocusing(t)).toBe(false);
    t = tick(t, t0 + 30 * 60_000);
    expect(t).toEqual({ phase: "idle", blocks: 1 });
  });
  it("pauses and resumes without losing time", () => {
    let t = startFocus(IDLE, t0);
    t = pause(t, t0 + 60_000);
    expect(remainingMs(t, t0 + 10 * 60_000)).toBe(24 * 60_000);
    expect(isFocusing(t)).toBe(true);
    t = resume(t, t0 + 10 * 60_000);
    expect(remainingMs(t, t0 + 10 * 60_000)).toBe(24 * 60_000);
  });
  it("stopping keeps the block count", () => {
    const t = tick(startFocus(IDLE, t0), t0 + 26 * 60_000);
    expect(stop(t)).toEqual({ phase: "idle", blocks: 1 });
  });
  it("formats mm:ss rounding up", () => {
    expect(formatTimer(59_001)).toBe("01:00");
    expect(formatTimer(0)).toBe("00:00");
  });
});

describe("page anchors", () => {
  it("triggers on '@p ' and '@p37 ' only", () => {
    expect("see @p ".match(ANCHOR_TRIGGER)).not.toBeNull();
    expect("@p37 ".match(ANCHOR_TRIGGER)?.[2]).toBe("37");
    expect("email@p ".match(ANCHOR_TRIGGER)).toBeNull();
    expect("@pizza ".match(ANCHOR_TRIGGER)).toBeNull();
  });
  it("resolves to the current page or the typed one, capped to the PDF", () => {
    expect(resolveAnchorTrigger("@p ".match(ANCHOR_TRIGGER)!, 12, 100)).toBe(12);
    expect(resolveAnchorTrigger("@p37 ".match(ANCHOR_TRIGGER)!, 12, 100)).toBe(37);
    expect(resolveAnchorTrigger("@p400 ".match(ANCHOR_TRIGGER)!, 12, 100)).toBe(100);
    expect(resolveAnchorTrigger("@p0 ".match(ANCHOR_TRIGGER)!, 12, 100)).toBeNull();
  });
  it("cleans quotes", () => {
    expect(quoteText("  Entropy of an\n isolated   system ")).toBe("Entropy of an isolated system");
    const long = quoteText("word ".repeat(300), 50);
    expect(long.endsWith("…")).toBe(true);
    expect(long.length).toBeLessThanOrEqual(51);
  });
  it("lists anchored pages in a doc", () => {
    const doc = {
      type: "doc",
      content: [
        { type: "paragraph", content: [{ type: "pageAnchor", attrs: { page: 37 } }] },
        { type: "blockquote", content: [{ type: "paragraph", content: [{ type: "pageAnchor", attrs: { page: 4 } }, { type: "pageAnchor", attrs: { page: 37 } }] }] },
      ],
    };
    expect(anchoredPages(doc)).toEqual([4, 37]);
  });
});

describe("highlight geometry", () => {
  const page = { left: 100, top: 200, width: 918, height: 1188 };
  it("converts client rects into PDF space and clips to the page", () => {
    const rects = toPdfRects([{ left: 130, top: 230, width: 150, height: 15 }, { left: 0, top: 0, width: 50, height: 50 }], page, 1.5);
    expect(rects).toEqual([{ x: 20, y: 20, w: 100, h: 10 }]);
  });
  it("merges touching spans on the same line, keeps lines apart", () => {
    const merged = mergeRects([
      { x: 10, y: 10, w: 20, h: 10 },
      { x: 31, y: 10.5, w: 20, h: 10 },
      { x: 10, y: 30, w: 40, h: 10 },
    ]);
    expect(merged).toHaveLength(2);
    expect(merged[0]).toEqual({ x: 10, y: 10, w: 41, h: 10.5 });
  });
});

import { SLASH_ITEMS, filterSlash } from "@/lib/study/slash";
describe("slash menu", () => {
  it("lists everything for an empty query", () => {
    expect(filterSlash("")).toHaveLength(SLASH_ITEMS.length);
  });
  it("prefers title prefixes, then keywords", () => {
    expect(filterSlash("ma").map((i) => i.id)).toEqual(["math", "mathBlock"]);
    expect(filterSlash("todo").map((i) => i.id)).toEqual(["checklist"]);
    expect(filterSlash("latex").map((i) => i.id)).toEqual(["math", "mathBlock"]);
    expect(filterSlash("page")[0].id).toBe("anchor");
    expect(filterSlash("zzz")).toEqual([]);
  });
});

import { formatExamUntil } from "@/lib/schedule/format";
describe("exam countdown", () => {
  it("counts calendar days from 2 days out, finer below", () => {
    const tue9am = new Date(2026, 10, 17, 9, 0).getTime();
    expect(formatExamUntil(new Date(2026, 10, 20, 8, 0).getTime(), tue9am)).toBe("3d"); // 71h away, still "Fri"
    expect(formatExamUntil(new Date(2026, 10, 18, 14, 0).getTime(), tue9am)).toBe("29h");
    expect(formatExamUntil(new Date(2026, 10, 17, 11, 30).getTime(), tue9am)).toBe("2h 30m");
  });
});
