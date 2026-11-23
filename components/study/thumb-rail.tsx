"use client";

import { motion } from "motion/react";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { springs } from "@/lib/motion";
import { useSurface } from "@/lib/surfaces";
import type { PDFDocumentProxy } from "@/lib/study/pdf-document";
import type { PageSize } from "@/lib/study/pages";
import { cancelIdle, idle } from "@/lib/study/pdf-text";
import { CAPTION_H, RAIL_W, THUMB_W, railLayout, railScrollFor, railWindow, thumbOrder } from "@/lib/study/rail";
import { renderThumb, thumbCache } from "@/lib/study/thumbnails";

export const THUMB_RAIL_ID = "study-thumb-rail";
/** after the reader scrolls the rail by hand, it stops following the PDF for this long */
const HANDS_OFF_MS = 1500;

/**
 * The thumbnail rail (PLAN_V2 §3.5, PLAN_V2_MOTION §4): page thumbnails down the PDF's left
 * edge. Virtualised like the PDF column (only the cells near the visible ones exist), drawn in
 * idle time (on-screen ones first, then outwards from the reading page) and kept in memory only.
 * One outline marks the current page and glides to the next one as you read; the rail scrolls to
 * keep it in view unless you are scrolling the rail yourself. Click (or Enter) jumps there;
 * ↑/↓/Home/End move between pages.
 */
export function ThumbRail({
  doc,
  cacheKey,
  sizes,
  page,
  padTop,
  onJump,
}: {
  doc: PDFDocumentProxy;
  cacheKey: string;
  sizes: PageSize[];
  /** the reading page */
  page: number;
  /** room for the top bar */
  padTop: number;
  onJump: (page: number) => void;
}) {
  const surface = useSurface("rail");
  const scroller = useRef<HTMLDivElement>(null);
  const layout = useMemo(() => railLayout(sizes, padTop + 12), [sizes, padTop]);
  const layoutRef = useRef(layout);
  const [view, setView] = useState({ top: 0, height: 0 });
  const win = useMemo(() => railWindow(layout, view.top, view.height || 800), [layout, view]);

  // refs the idle-time drawing reads (it runs outside render)
  const winRef = useRef(win);
  const pageRef = useRef(page);
  useEffect(() => {
    layoutRef.current = layout;
    winRef.current = win;
    pageRef.current = page;
  });

  // ---- measure; one frame of work per scroll, like the PDF column
  const frame = useRef(0);
  const measure = () => {
    const el = scroller.current;
    if (!el) return;
    setView((v) => (v.top === el.scrollTop && v.height === el.clientHeight ? v : { top: el.scrollTop, height: el.clientHeight }));
  };
  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const ro = new ResizeObserver(() => measure());
    ro.observe(el);
    return () => {
      ro.disconnect();
      cancelAnimationFrame(frame.current);
    };
  }, []);

  // ---- follow the reading page, unless the reader is scrolling the rail
  const handsOff = useRef(0);
  const ownScroll = useRef(false);
  const onScroll = () => {
    if (ownScroll.current) ownScroll.current = false;
    else handsOff.current = performance.now();
    if (frame.current) return;
    frame.current = requestAnimationFrame(() => {
      frame.current = 0;
      measure();
    });
  };
  const bringIntoView = (p: number, force = false) => {
    const el = scroller.current;
    if (!el) return;
    if (!force && performance.now() - handsOff.current < HANDS_OFF_MS) return;
    const top = railScrollFor(layoutRef.current, p, el.scrollTop, el.clientHeight);
    if (Math.abs(top - el.scrollTop) < 1) return;
    ownScroll.current = true;
    el.scrollTop = top;
  };
  // on opening: the reading page in view at once
  useLayoutEffect(() => {
    bringIntoView(pageRef.current, true);
    measure();
     
  }, []);
  useEffect(() => {
    bringIntoView(page);
     
  }, [page]);

  // ---- draw thumbnails in idle time: on-screen first, then outwards from the reading page
  const [urls, setUrls] = useState<ReadonlyMap<number, string>>(() => new Map(thumbCache(cacheKey)));
  useEffect(() => {
    const cache = thumbCache(cacheKey);
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    let cancelled = false;
    let handle = 0;
    const step = async () => {
      if (cancelled) return;
      const next = thumbOrder(doc.numPages, winRef.current, pageRef.current, new Set(cache.keys()))[0];
      if (next === undefined) return; // every page drawn
      try {
        const url = await renderThumb(doc, next, THUMB_W, dpr);
        if (cancelled) return URL.revokeObjectURL(url);
        cache.set(next, url);
      } catch {
        if (cancelled) return; // the PDF closed under us
        cache.set(next, ""); // can't be drawn: leave its placeholder, don't retry
      }
      setUrls(new Map(cache));
      handle = idle(() => void step());
    };
    handle = idle(() => void step());
    return () => {
      cancelled = true;
      cancelIdle(handle);
    };
  }, [doc, cacheKey]);

  // ---- keyboard: ↑/↓ move between pages, Home/End to the ends; the focused cell is brought into view
  // Move focus to a page's cell. It may be far off (End), so scroll there and render the new cells
  // synchronously first: focus never drops out of the rail, and a fast run of keys counts from
  // where the last one landed.
  const focusPage = (p: number) => {
    const target = Math.min(sizes.length, Math.max(1, p));
    const el = scroller.current;
    if (!el) return;
    // just enough scroll to show it below the top bar (arrow keys step smoothly through the list)
    const l = layoutRef.current;
    const top = l.tops[target - 1] - padTop - 12;
    const bottom = l.tops[target - 1] + l.thumbs[target - 1] + CAPTION_H + 12;
    const next = top < el.scrollTop ? top : bottom > el.scrollTop + el.clientHeight ? bottom - el.clientHeight : el.scrollTop;
    if (next !== el.scrollTop) {
      ownScroll.current = true;
      el.scrollTop = next;
    }
    flushSync(() => setView({ top: el.scrollTop, height: el.clientHeight }));
    el.querySelector<HTMLElement>(`[data-thumb="${target}"]`)?.focus({ preventScroll: true });
  };
  const onKeyDown = (e: React.KeyboardEvent) => {
    const at = Number((e.target as HTMLElement).closest<HTMLElement>("[data-thumb]")?.dataset.thumb ?? page);
    const to = e.key === "ArrowDown" ? at + 1 : e.key === "ArrowUp" ? at - 1 : e.key === "Home" ? 1 : e.key === "End" ? sizes.length : null;
    if (to === null) return;
    e.preventDefault();
    handsOff.current = performance.now();
    focusPage(to);
  };

  const cells: number[] = [];
  for (let p = win.from; p <= win.to; p++) cells.push(p);
  // one tab stop for the whole rail (arrows move within it): the reading page, or the first cell shown
  const tabStop = page >= win.from && page <= win.to ? page : win.from;

  return (
    <motion.nav
      id={THUMB_RAIL_ID}
      aria-label="Pages"
      {...surface.panel}
      className="absolute inset-y-0 left-0 z-[15] border-r border-border bg-bg"
      style={{ width: RAIL_W }}
      onKeyDown={onKeyDown}
    >
      <motion.div ref={scroller} layoutScroll onScroll={onScroll} className="thumb-rail h-full overflow-y-auto" style={{ overscrollBehavior: "contain" }}>
        <div className="relative" style={{ height: layout.total }}>
          {cells.map((p) => {
            const url = urls.get(p);
            const h = layout.thumbs[p - 1];
            const current = p === page;
            return (
              <button
                key={p}
                type="button"
                data-thumb={p}
                aria-label={`Page ${p} of ${sizes.length}`}
                aria-current={current ? "page" : undefined}
                tabIndex={p === tabStop ? 0 : -1}
                onClick={() => onJump(p)}
                className="thumb absolute left-4 flex flex-col items-center rounded-[4px]"
                style={{ top: layout.tops[p - 1], width: THUMB_W }}
              >
                <span className="thumb-img relative block overflow-hidden rounded-[3px] bg-surface-2 shadow-elev-1" style={{ width: THUMB_W, height: h }}>
                  {url && (
                    // eslint-disable-next-line @next/next/no-img-element -- an in-memory object URL, nothing for next/image to optimise
                    <img
                      src={url}
                      alt=""
                      draggable={false}
                      onLoad={(e) => (e.currentTarget.dataset.loaded = "")}
                      className="absolute inset-0 h-full w-full"
                    />
                  )}
                </span>
                {/* one outline for the whole rail: it glides from page to page as you read */}
                {current && (
                  <motion.span
                    layoutId={`thumb-current-${cacheKey}`}
                    transition={springs.settle}
                    aria-hidden
                    className="pointer-events-none absolute -left-[4px] -top-[4px] rounded-[6px] ring-2 ring-accent"
                    style={{ width: THUMB_W + 8, height: h + 8 }}
                  />
                )}
                <span className={`tabular mt-1 text-[11px] leading-[18px] ${current ? "text-text" : "text-text-faint"}`} style={{ height: CAPTION_H - 4 }}>
                  {p}
                </span>
              </button>
            );
          })}
        </div>
      </motion.div>
    </motion.nav>
  );
}
