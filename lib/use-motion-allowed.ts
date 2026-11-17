"use client";

import { useReducedMotion } from "motion/react";
import { usePrefs } from "@/lib/prefs";

/** False when the OS or the in-app toggle asks for reduced motion. Gate ambient loops with this. */
export function useMotionAllowed(): boolean {
  const osReduced = useReducedMotion();
  const appReduced = usePrefs((s) => s.reducedMotion);
  return !osReduced && !appReduced;
}
