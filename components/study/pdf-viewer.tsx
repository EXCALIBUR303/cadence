"use client";

import { AnimatePresence, animate } from "motion/react";
import { useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { Highlight, HighlightRect } from "@/lib/db/types";
import { PdfReadError } from "@/lib/materials/pdf";
import { PANEL_MS, springs } from "@/lib/motion";
import { HIGHLIGHT_COLORS, HIGHLIGHT_LABEL, toPdfRects, type HighlightColor } from "@/lib/study/highlights";
import {
  anchorAt,
  canvasScale,
  currentPage,
  layoutColumn,
  renderWindow,
  scrollTopFor,
  scrollTopForAnchor,
  visiblePages,
  type ColumnLayout,
  type PageSize,
} from "@/lib/study/pages";
import { openPdf, readPageSizes, type OpenPdf } from "@/lib/study/pdf-document";
import type { PageMatch } from "@/lib/study/pdf-search";
import { RAIL_W } from "@/lib/study/rail";
import { useMotionAllowed } from "@/lib/use-motion-allowed";
import { PdfPage } from "./pdf-page";
import { ThumbRail } from "./thumb-rail";
import { usePdfFind, type FindQuery, type FindStatus } from "./use-pdf-find";
import { Skeleton } from "@/components/ds/skeleton";

export interface PdfViewerHandle {
  /** Jump to a page (1-based), optionally `y` points into it. Instant, with a brief outline on the page. */
  scrollToPage: (page: number, y?: number) => void;
  /** Focus the scroll area so PageUp/PageDown/arrows work. */
  focus: () => void;
  /** ⌘F: move to the next (1) or previous (-1) match, wrapping. */
  findStep: (dir: 1 | -1) => void;
}

export interface PdfSelection {
  page: number;
  rects: HighlightRect[];
  text: string;
}

const PAD_X = 24;
const MAX_COLUMN = 1100;
/** Settle delay before canvases re-render at a new size. */
const SETTLE_MS = 180;

type Popover =
  | { kind: "selection"; x: number; y: number; selection: PdfSelection }
  | { kind: "highlight"; x: number; y: number; highlight: Highlight };

/**
 * Virtualized pdf.js column: only pages within a viewport of the visible area exist
 * in the DOM, each canvas is painted off-screen and swapped in, and the scroll handler
 * does a binary search per frame and nothing else. Fit-width × `zoom`.
 */
export function PdfViewer({
  ref,
  blob,
  cacheKey,
  find,
  onFindStatus,
  rail,
  railOverlay,
  onRailJumped,
  initialPage,
  zoom,
  padTop,
  highlights,
  dim,
  onReady,
  onError,
  onPageChange,
  onPagesSeen,
  onScrollActivity,
  onHighlight,
  onSendToNotes,
  onRemoveHighlight,
}: {
  ref?: React.Ref<PdfViewerHandle>;
  blob: Blob;
  /** the material's id: page text read for ⌘F is kept in memory under it */
  cacheKey: string;
  /** the open ⌘F search, if any */
  find: FindQuery | null;
  onFindStatus: (status: FindStatus) => void;
  /** the thumbnail rail is open */
  rail: boolean;
  /** phones: the rail covers the PDF's left edge instead of moving it over */
  railOverlay: boolean;
  /** a thumbnail was chosen (phones close the rail then) */
  onRailJumped: () => void;
  initialPage: number;
  zoom: number;
  /** space reserved under the (auto-hiding) top bar */
  padTop: number;
  highlights: Highlight[];
  /** "dimmed paper" filter in dark theme */
  dim: boolean;
  onReady: (pageCount: number) => void;
  onError: (message: string) => void;
  onPageChange: (page: number) => void;
  onPagesSeen: (pages: number[]) => void;
  onScrollActivity: () => void;
  onHighlight: (color: HighlightColor, selection: PdfSelection) => void;
  onSendToNotes: (selection: PdfSelection, existing?: Highlight) => void;
  onRemoveHighlight: (highlight: Highlight) => void;
}) {
  const scroller = useRef<HTMLDivElement>(null);
  const [pdf, setPdf] = useState<OpenPdf | null>(null);
  const [sizes, setSizes] = useState<PageSize[] | null>(null);
  // the pane's width as measured; the column is that minus the gutters and, while the rail is
  // open beside it, the rail
  const [pane, setPane] = useState(0);
  const [settledPane, setSettledPane] = useState(0);
  const inset = rail && !railOverlay ? RAIL_W : 0;
  // canvases redraw for the new width only once the rail's slide is over
  const [settledInset, setSettledInset] = useState(inset);
  useEffect(() => {
    const id = setTimeout(() => setSettledInset(inset), PANEL_MS + SETTLE_MS);
    return () => clearTimeout(id);
  }, [inset]);
  const columnFor = (w: number, gap: number) => (w > 0 ? Math.min(MAX_COLUMN, w - PAD_X * 2 - gap) : 0);
  const width = columnFor(pane, inset);
  const settledWidth = columnFor(settledPane, settledInset);
  const [win, setWin] = useState({ from: 1, to: 0 });
  const [flash, setFlash] = useState<{ page: number; n: number }>({ page: 0, n: 0 });
  const [popover, setPopover] = useState<Popover | null>(null);
  const [dpr, setDpr] = useState(1);

  // latest callbacks without re-subscribing listeners
  const cb = useRef({ onReady, onError, onPageChange, onPagesSeen, onScrollActivity, onFindStatus });
  useEffect(() => {
    cb.current = { onReady, onError, onPageChange, onPagesSeen, onScrollActivity, onFindStatus };
  });

  // ---- open the document
  useEffect(() => {
    let opened: OpenPdf | undefined;
    const signal = { cancelled: false };
    void openPdf(blob)
      .then(async (p) => {
        if (signal.cancelled) return p.close();
        opened = p;
        setPdf(p);
        setSizes(Array.from({ length: p.doc.numPages }, () => p.firstSize));
        cb.current.onReady(p.doc.numPages);
        const real = await readPageSizes(p.doc, signal);
        if (real && !signal.cancelled) setSizes(real);
      })
      .catch((e: unknown) => {
        if (!signal.cancelled) cb.current.onError(e instanceof PdfReadError ? e.message : "This PDF couldn't be opened.");
      });
    return () => {
      signal.cancelled = true;
      opened?.close();
    };
  }, [blob]);

  // ---- measure the pane (and device pixel ratio)
  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    let settle: ReturnType<typeof setTimeout> | undefined;
    const ro = new ResizeObserver(([entry]) => {
      // a collapsed pane (Notes only) keeps its last layout, so the reader's place survives
      if (entry.contentRect.width < 160) return;
      const w = entry.contentRect.width;
      setPane(w);
      setDpr(canvasScale(window.devicePixelRatio));
      clearTimeout(settle);
      // first measurement renders at once; later ones wait for the resize to settle
      setSettledPane((prev) => (prev === 0 ? w : prev));
      settle = setTimeout(() => setSettledPane(w), SETTLE_MS);
    });
    ro.observe(el);
    return () => {
      ro.disconnect();
      clearTimeout(settle);
    };
  }, []);

  const layout = useMemo<ColumnLayout | null>(
    () => (sizes && width > 0 ? layoutColumn(sizes, width, zoom, padTop, 48) : null),
    [sizes, width, zoom, padTop],
  );
  const renderLayout = useMemo<ColumnLayout | null>(
    () => (sizes && settledWidth > 0 ? layoutColumn(sizes, settledWidth, zoom, padTop, 48) : null),
    [sizes, settledWidth, zoom, padTop],
  );

  // ---- scroll: one rAF per frame, state only when the window or page actually changes
  const layoutRef = useRef<ColumnLayout | null>(null);
  const lastPage = useRef(0);
  // the reading page, as state, for the rail's outline
  const [reading, setReading] = useState(initialPage);
  const seen = useRef(new Set<number>());
  const frame = useRef(0);
  const measure = () => {
    const el = scroller.current;
    const l = layoutRef.current;
    if (!el || !l) return;
    const top = el.scrollTop;
    const h = el.clientHeight;
    const w = renderWindow(l, top, h, 1);
    setWin((prev) => (prev.from === w.from && prev.to === w.to ? prev : w));
    const page = currentPage(l, top, h);
    if (page !== lastPage.current) {
      lastPage.current = page;
      setReading(page);
      cb.current.onPageChange(page);
    }
    const vis = visiblePages(l, top, h);
    let grew = false;
    for (const p of vis) {
      if (!seen.current.has(p)) {
        seen.current.add(p);
        grew = true;
      }
    }
    if (grew) cb.current.onPagesSeen([...seen.current]);
  };

  // ---- keep the reader's place when the layout changes; jump to the last page the first time
  const prevLayout = useRef<ColumnLayout | null>(null);
  const prevInset = useRef(inset);
  const content = useRef<HTMLDivElement>(null);
  const motionOk = useMotionAllowed();
  const placed = useRef(false);
  // a reveal of the current match that hasn't landed yet. A smooth scroll is cancelled by any
  // scrollTop write, and the re-anchoring below writes one when the column re-lays out just after
  // Study opens (the panes settling); without this the page stayed at the top of the match's page
  // with the match out of view (stage 12, found as an intermittent e2e failure)
  const revealing = useRef<{ page: number; top: number } | null>(null);
  useLayoutEffect(() => {
    const el = scroller.current;
    layoutRef.current = layout;
    if (!el || !layout || !pdf) return;
    if (!placed.current) {
      placed.current = true;
      el.scrollTop = scrollTopFor(layout, initialPage, 0, padTop);
    } else if (prevLayout.current && prevLayout.current !== layout) {
      const prev = prevLayout.current;
      const oldTop = el.scrollTop;
      const anchor = anchorAt(prev, oldTop + padTop);
      el.scrollTop = scrollTopForAnchor(layout, anchor) - padTop;
      const r = revealing.current;
      if (r) el.scrollTop = Math.max(0, layout.tops[r.page - 1] + r.top * layout.scales[r.page - 1] - padTop - el.clientHeight * 0.3);
      // The rail opened or closed: the column re-laid out once, at its new width. Play that as a
      // transform (PLAN_V2_MOTION §4): start the new layout scaled and shifted to look exactly like
      // the old one around the page being read, then spring it home. Not when the PDF is zoomed
      // wider than the pane (its sideways scroll makes "where it was" ambiguous).
      if (prevInset.current !== inset && motionOk && content.current && el.scrollWidth <= el.clientWidth + 1) {
        const i = anchor.page - 1;
        const dx = (prevInset.current - inset) / 2;
        const dy = prev.tops[i] - oldTop - (layout.tops[i] - el.scrollTop);
        const s = prev.widths[i] / layout.widths[i];
        content.current.style.transformOrigin = `${(pane - inset) / 2}px ${layout.tops[i]}px`;
        animate(content.current, { x: [dx, 0], y: [dy, 0], scale: [s, 1] }, springs.panel);
      }
    }
    prevInset.current = inset;
    prevLayout.current = layout;
    measure();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [layout, pdf]);

  const onScroll = () => {
    cb.current.onScrollActivity();
    setPopover((p) => (p ? null : p));
    if (frame.current) return;
    frame.current = requestAnimationFrame(() => {
      frame.current = 0;
      measure();
    });
  };
  useEffect(() => () => cancelAnimationFrame(frame.current), []);

  // end of a text drag: drop pdf.js's "selecting" cover (see PdfPage)
  useEffect(() => {
    const reset = () => scroller.current?.querySelectorAll(".textLayer.selecting").forEach((el) => el.classList.remove("selecting"));
    document.addEventListener("pointerup", reset);
    window.addEventListener("blur", reset);
    return () => {
      document.removeEventListener("pointerup", reset);
      window.removeEventListener("blur", reset);
    };
  }, []);

  // ---- ⌘F: matches per page, the current one, and its status for the bar
  const finder = usePdfFind(pdf?.doc ?? null, cacheKey, find);
  const { total, index, read, pageCount: findPages, done } = finder.status;
  useEffect(() => {
    cb.current.onFindStatus({ total, index, read, pageCount: findPages, done });
  }, [total, index, read, findPages, done]);

  // bring the current match into view: smoothly when it is near, at once when it is far
  const activePage = finder.active?.page ?? 0;
  const activeN = finder.active?.n ?? -1;
  const activeTop = activePage ? (finder.byPage.get(activePage)?.[activeN]?.top ?? 0) : 0;
  const closing = !!find?.closing;
  // a match can be chosen before the column is laid out (a ⌘K hit opening the PDF): wait for it
  const ready = layout !== null && pdf !== null;
  useEffect(() => {
    const el = scroller.current;
    const l = layoutRef.current;
    if (!el || !l || !activePage || closing) {
      revealing.current = null;
      return;
    }
    const i = activePage - 1;
    const y = l.tops[i] + activeTop * l.scales[i];
    const viewTop = el.scrollTop + padTop;
    const viewBottom = el.scrollTop + el.clientHeight - 48;
    if (y >= viewTop && y + 24 <= viewBottom) {
      revealing.current = null;
      return; // already in view: don't move the page
    }
    const target = Math.max(0, y - padTop - el.clientHeight * 0.3);
    const near = Math.abs(target - el.scrollTop) < el.clientHeight * 3;
    revealing.current = { page: activePage, top: activeTop };
    el.scrollTo({ top: target, behavior: near && motionOk ? "smooth" : "auto" });
    const landed = setTimeout(() => (revealing.current = null), 900); // a smooth scroll is done by then
    return () => clearTimeout(landed);
  }, [activePage, activeN, activeTop, finder.ring, closing, padTop, motionOk, ready]);

  const scrollToPage = (page: number, y?: number) => {
    const el = scroller.current;
    const l = layoutRef.current;
    if (!el || !l) return;
    const i = Math.min(l.tops.length, Math.max(1, page)) - 1;
    const offset = y !== undefined ? Math.max(0, y * l.scales[i] - 96) : 0;
    el.scrollTop = scrollTopFor(l, i + 1, offset, padTop);
    setFlash((f) => ({ page: i + 1, n: f.n + 1 }));
  };

  useImperativeHandle(
    ref,
    () => ({
      scrollToPage,
      focus() {
        scroller.current?.focus({ preventScroll: true });
      },
      findStep(dir) {
        finder.step(dir);
      },
    }),
    // no list: the handle reads this render's finder and layout (it is cheap to rebuild)
  );

  // ---- selection → highlight / send-to-notes toolbar; click on a highlight → its menu
  const highlightsByPage = useMemo(() => {
    const m = new Map<number, Highlight[]>();
    for (const h of highlights) {
      const list = m.get(h.page) ?? [];
      list.push(h);
      m.set(h.page, list);
    }
    return m;
  }, [highlights]);

  const onPointerUp = (e: React.PointerEvent) => {
    const l = layoutRef.current;
    if (!l) return;
    // let the browser finish updating the selection
    requestAnimationFrame(() => {
      const sel = window.getSelection();
      const host = scroller.current;
      if (!host) return;
      if (sel && !sel.isCollapsed && sel.rangeCount > 0) {
        const range = sel.getRangeAt(0);
        const startEl = range.startContainer instanceof Element ? range.startContainer : range.startContainer.parentElement;
        const pageEl = startEl?.closest<HTMLElement>("[data-page]");
        if (!pageEl || !host.contains(pageEl)) return;
        const page = Number(pageEl.dataset.page);
        const box = pageEl.getBoundingClientRect();
        const rects = toPdfRects([...range.getClientRects()], box, l.scales[page - 1]);
        const text = sel.toString().trim();
        if (rects.length === 0 || !text) return;
        const last = range.getBoundingClientRect();
        setPopover({ kind: "selection", x: last.left + last.width / 2, y: last.top, selection: { page, rects, text } });
        return;
      }
      // plain click: did it land on a highlight?
      const target = document.elementFromPoint(e.clientX, e.clientY);
      const pageEl = target?.closest<HTMLElement>("[data-page]");
      if (!pageEl) return setPopover(null);
      const page = Number(pageEl.dataset.page);
      const box = pageEl.getBoundingClientRect();
      const scale = l.scales[page - 1];
      const px = (e.clientX - box.left) / scale;
      const py = (e.clientY - box.top) / scale;
      const hit = (highlightsByPage.get(page) ?? []).find((h) =>
        h.rects.some((r) => px >= r.x && px <= r.x + r.w && py >= r.y - 1 && py <= r.y + r.h + 1),
      );
      setPopover(hit ? { kind: "highlight", x: e.clientX, y: e.clientY - 8, highlight: hit } : null);
    });
  };

  const clearSelection = () => {
    window.getSelection()?.removeAllRanges();
    setPopover(null);
  };

  const pages: number[] = [];
  for (let p = win.from; p <= win.to; p++) pages.push(p);

  return (
    <div className="relative h-full">
      <div
        ref={scroller}
        tabIndex={0}
        role="document"
        aria-label="PDF"
        onScroll={onScroll}
        onPointerUp={onPointerUp}
        onKeyDown={(e) => {
          if (e.key === "Escape") clearSelection();
        }}
        className="pdf-scroller h-full overflow-y-auto overflow-x-auto outline-none"
        data-dim={dim || undefined}
        style={{ overscrollBehavior: "contain", scrollPaddingTop: padTop }}
      >
        {pdf && layout && sizes ? (
          <div ref={content} className="relative" style={{ height: layout.total, minWidth: layout.widths[0] + PAD_X * 2, marginLeft: inset }}>
            {pages.map((p) => (
              <PdfPage
                key={p}
                doc={pdf.doc}
                pageNumber={p}
                size={sizes[p - 1]}
                top={layout.tops[p - 1]}
                width={layout.widths[p - 1]}
                height={layout.heights[p - 1]}
                scale={layout.scales[p - 1]}
                renderScale={(renderLayout ?? layout).scales[p - 1]}
                dpr={dpr}
                highlights={highlightsByPage.get(p) ?? EMPTY}
                flash={flash.page === p ? flash.n : 0}
                finds={finder.byPage.get(p) ?? NO_FINDS}
                findCurrent={activePage === p ? activeN : -1}
                findRing={finder.ring}
                findFading={closing}
              />
            ))}
          </div>
        ) : (
          <div className="mx-auto flex flex-col gap-4 px-6" style={{ paddingTop: padTop, maxWidth: MAX_COLUMN }} aria-busy="true" aria-label="Opening PDF">
            <Skeleton className="aspect-[612/792] w-full" />
          </div>
        )}
      </div>

      <AnimatePresence>
        {rail && pdf && sizes && (
          <ThumbRail
            key="rail"
            doc={pdf.doc}
            cacheKey={cacheKey}
            sizes={sizes}
            page={reading}
            padTop={padTop}
            onJump={(p) => {
              scrollToPage(p);
              onRailJumped();
            }}
          />
        )}
      </AnimatePresence>

      {popover && (
        <div
          role="toolbar"
          aria-label={popover.kind === "selection" ? "Highlight selection" : "Highlight"}
          className="fixed z-40 flex -translate-x-1/2 -translate-y-full items-center gap-1 surface-l4 rounded-pill border border-border-strong p-1"
          style={{ left: popover.x, top: popover.y - 8 }}
          onPointerDown={(e) => e.preventDefault()} // keep the text selection alive
        >
          {popover.kind === "selection" ? (
            <>
              {HIGHLIGHT_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  aria-label={`Highlight ${HIGHLIGHT_LABEL[c].toLowerCase()}`}
                  className="grid size-8 place-items-center rounded-pill hover:bg-surface-2"
                  onClick={() => {
                    onHighlight(c, popover.selection);
                    clearSelection();
                  }}
                >
                  <span className="hl-swatch size-3.5 rounded-pill" data-color={c} />
                </button>
              ))}
              <span className="mx-0.5 h-5 w-px bg-border" />
              <button
                type="button"
                className="rounded-pill px-3 py-1.5 text-xs text-text hover:bg-surface-2"
                onClick={() => {
                  onSendToNotes(popover.selection);
                  clearSelection();
                }}
              >
                Send to notes
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                className="rounded-pill px-3 py-1.5 text-xs text-text hover:bg-surface-2"
                onClick={() => {
                  const h = popover.highlight;
                  onSendToNotes({ page: h.page, rects: h.rects, text: h.text }, h);
                  setPopover(null);
                }}
              >
                Send to notes
              </button>
              <button
                type="button"
                className="rounded-pill px-3 py-1.5 text-xs text-text-muted hover:bg-surface-2 hover:text-text"
                onClick={() => {
                  onRemoveHighlight(popover.highlight);
                  setPopover(null);
                }}
              >
                Remove
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}

const EMPTY: Highlight[] = [];
const NO_FINDS: PageMatch[] = [];
