"use client";

import type { Transition } from "motion/react";
import { usePrefs } from "@/lib/prefs";
import { springs, reducedTransition, type SpringName } from "@/lib/motion";

/**
 * Resolve a spring preset (or custom transition) for the current motion pref.
 * Reduced motion -> transforms land instantly, opacity fades over 120ms.
 * Always animate opacity alongside any transform so the change stays visible.
 */
export function useTransition(preset: SpringName | Transition): Transition {
  const reduced = usePrefs((s) => s.reducedMotion);
  if (reduced) return reducedTransition;
  return typeof preset === "string" ? springs[preset] : preset;
}
