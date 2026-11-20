"use client";

import { useMagneticPull } from "motion-plus/react";
import { useTransform } from "motion/react";
import { useRef, useSyncExternalStore } from "react";
import { useMotionAllowed } from "@/lib/use-motion-allowed";

const FINE = "(hover: hover) and (pointer: fine)";
const subscribe = (cb: () => void) => {
  const mq = window.matchMedia(FINE);
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
};

/**
 * A primary button that leans a few pixels toward the pointer (Motion+ useMagneticPull).
 * Reserved for the two main calls to action on Today ("Revise next", "Resume"): one per
 * card, never on dense controls.
 *
 *   const [ref, style] = useMagnetic<HTMLAnchorElement>();
 *   <motion.a ref={ref} style={style} …>
 *
 * `style` is undefined (so nothing moves) with reduced motion or on touch / coarse
 * pointers. The pull is clamped to `max` px so a large target can't wander.
 * useMagneticPull tracks any <a>/<button> the pointer is over; no <Cursor> is needed.
 */
export function useMagnetic<T extends HTMLElement>({ pull = 0.12, max = 6 }: { pull?: number; max?: number } = {}) {
  const ref = useRef<T>(null);
  const allowed = useMotionAllowed();
  const fine = useSyncExternalStore(
    subscribe,
    () => window.matchMedia(FINE).matches,
    () => false,
  );
  const raw = useMagneticPull(ref, pull);
  const clamp = (v: number) => Math.max(-max, Math.min(max, v));
  const x = useTransform(raw.x, clamp);
  const y = useTransform(raw.y, clamp);
  return [ref, allowed && fine ? { x, y } : undefined] as const;
}
