"use client";

import { useMotionValue, useSpring } from "motion/react";
import { useEffect, type RefObject } from "react";

/** Pointer position over `area` as springs in -1…1; zero (and still) when parallax is off. */
export function useParallax(area: RefObject<HTMLElement | null>, enabled: boolean) {
  const px = useMotionValue(0);
  const py = useMotionValue(0);
  const sx = useSpring(px, { stiffness: 90, damping: 18 });
  const sy = useSpring(py, { stiffness: 90, damping: 18 });
  useEffect(() => {
    const el = area.current;
    if (!enabled || !el) {
      px.set(0);
      py.set(0);
      return;
    }
    const move = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      px.set(Math.max(-1, Math.min(1, ((e.clientX - r.left) / r.width) * 2 - 1)));
      py.set(Math.max(-1, Math.min(1, ((e.clientY - r.top) / r.height) * 2 - 1)));
    };
    const leave = () => {
      px.set(0);
      py.set(0);
    };
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerleave", leave);
    return () => {
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerleave", leave);
    };
  }, [area, enabled, px, py]);
  return { sx, sy };
}
