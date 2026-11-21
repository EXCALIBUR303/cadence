"use client";

import { useScroll, useTransform, type MotionValue } from "motion/react";
import { createContext, useContext, useLayoutEffect, useRef } from "react";

/**
 * One scroll listener for the whole landing page. Every scroll-driven piece (the rings, the week
 * assembling, the sky) derives from this single `scrollY` instead of starting its own listener.
 */
const PageScroll = createContext<MotionValue<number> | null>(null);

export function PageScrollProvider({ children }: { children: React.ReactNode }) {
  const { scrollY } = useScroll();
  return <PageScroll.Provider value={scrollY}>{children}</PageScroll.Provider>;
}

export function usePageScroll(): MotionValue<number> {
  const v = useContext(PageScroll);
  if (!v) throw new Error("usePageScroll needs <PageScrollProvider>");
  return v;
}

/**
 * How far through a tall, sticky section the page has scrolled: 0 when its top meets the top of
 * the window, 1 when its bottom meets the bottom. Its position is measured on resize only (layout
 * is read then, never per frame).
 */
export function useSectionProgress(ref: React.RefObject<HTMLElement | null>): MotionValue<number> {
  const scrollY = usePageScroll();
  const box = useRef({ top: 0, span: 1 });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => {
      const r = el.getBoundingClientRect();
      box.current = { top: r.top + window.scrollY, span: Math.max(1, r.height - window.innerHeight) };
    };
    measure();
    // the page above can change height too (fonts, the dial arriving): watch the whole body
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    ro.observe(document.body);
    window.addEventListener("resize", measure);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [ref]);
  return useTransform(scrollY, (y) => Math.min(1, Math.max(0, (y - box.current.top) / box.current.span)));
}
