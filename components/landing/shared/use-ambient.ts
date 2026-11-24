"use client";

import { useEffect, useState, type RefObject } from "react";
import { useLanding } from "./landing-context";

/**
 * Whether an ambient loop (the orbit's turn, the Gate's camera drift, dust) should run right now
 * (docs/v3/ARCHITECTURE.md §2.3.2): the tab is visible, the area is on screen, the pointer or
 * focus is not inside it, and motion is allowed. Landings only; the app has no ambient loops.
 */
export function ambientRuns(s: { visible: boolean; inView: boolean; hovered: boolean; allowed: boolean }): boolean {
  return s.visible && s.inView && !s.hovered && s.allowed;
}

export function useAmbient(area: RefObject<HTMLElement | null>): boolean {
  const { reduced } = useLanding();
  const [visible, setVisible] = useState(true);
  const [inView, setInView] = useState(true);
  const [hovered, setHovered] = useState(false);

  useEffect(() => {
    const onVisibility = () => setVisible(document.visibilityState === "visible");
    onVisibility();
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, []);

  useEffect(() => {
    const el = area.current;
    if (!el) return;
    const io = new IntersectionObserver(([entry]) => setInView(entry.isIntersecting), { threshold: 0.05 });
    io.observe(el);
    const on = () => setHovered(true);
    const off = () => setHovered(false);
    el.addEventListener("pointerenter", on);
    el.addEventListener("pointerleave", off);
    el.addEventListener("focusin", on);
    el.addEventListener("focusout", off);
    return () => {
      io.disconnect();
      el.removeEventListener("pointerenter", on);
      el.removeEventListener("pointerleave", off);
      el.removeEventListener("focusin", on);
      el.removeEventListener("focusout", off);
    };
  }, [area]);

  return ambientRuns({ visible, inView, hovered, allowed: !reduced });
}
