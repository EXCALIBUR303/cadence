"use client";

import type { TargetAndTransition, Transition } from "motion/react";
import { PANEL_MS, exitAfter, springs } from "@/lib/motion";
import { useMediaQuery } from "@/lib/use-media-query";
import { useMotionAllowed } from "@/lib/use-motion-allowed";

/**
 * How surfaces come and go (PLAN_V2_MOTION §3, docs/MOTION.md rule 9). One place, so every
 * dialog, sheet and scrim in the app moves the same way:
 *   dialog  scale 0.97 → 1 with opacity, on the panel spring
 *   sheet   slides up from the bottom edge, its own axis
 *   scrim   a linear fade behind either
 * Exits run at 70% of the entrance and ease in. Reduced motion: nothing travels or scales,
 * everything is a 120 ms fade.
 */
export type SurfaceKind = "dialog" | "sheet" | "drawer" | "rail";

type MotionProps = { initial: TargetAndTransition; animate: TargetAndTransition; exit: TargetAndTransition; transition: Transition };

const SCRIM_MS = 200;

export const surfaceMotion: Record<SurfaceKind | "scrim", MotionProps> = {
  scrim: {
    initial: { opacity: 0 },
    animate: { opacity: 1 },
    exit: { opacity: 0, transition: { ...exitAfter(SCRIM_MS), ease: "linear" } },
    transition: { duration: SCRIM_MS / 1000, ease: "linear" },
  },
  dialog: {
    initial: { opacity: 0, scale: 0.97 },
    animate: { opacity: 1, scale: 1 },
    exit: { opacity: 0, scale: 0.97, transition: exitAfter(PANEL_MS) },
    transition: springs.panel,
  },
  sheet: {
    // opacity rides along so the reduced-motion path (no travel) still has something to fade
    initial: { opacity: 0, y: "100%" },
    animate: { opacity: 1, y: 0 },
    exit: { opacity: 0, y: "100%", transition: exitAfter(PANEL_MS) },
    transition: { ...springs.panel, opacity: { duration: 0.12, ease: "linear" } },
  },
  // the Study notes drawer: in from the right edge, its own axis (PLAN_V2_MOTION §4 "Drawer: opens on panel")
  drawer: {
    initial: { opacity: 0, x: "100%" },
    animate: { opacity: 1, x: 0 },
    exit: { opacity: 0, x: "100%", transition: exitAfter(PANEL_MS) },
    transition: { ...springs.panel, opacity: { duration: 0.12, ease: "linear" } },
  },
  // the Study thumbnail rail: the drawer's mirror, in from the left edge (PLAN_V2_MOTION §4)
  rail: {
    initial: { opacity: 0, x: "-100%" },
    animate: { opacity: 1, x: 0 },
    exit: { opacity: 0, x: "-100%", transition: exitAfter(PANEL_MS) },
    transition: { ...springs.panel, opacity: { duration: 0.12, ease: "linear" } },
  },
};

const REDUCED: MotionProps = {
  initial: { opacity: 0 },
  animate: { opacity: 1 },
  exit: { opacity: 0, transition: { duration: 0.08, ease: "linear" } },
  transition: { duration: 0.12, ease: "linear" },
};

/** Phones get a bottom sheet, wider screens a centred dialog. */
export const SHEET_BELOW = "(min-width: 640px)";

/**
 * Motion props for a modal surface and its scrim. `kind: "adaptive"` is a sheet below the `sm`
 * breakpoint and a dialog above it (the layout classes must match: `place-items-end
 * sm:place-items-center`).
 */
export function useSurface(kind: SurfaceKind | "adaptive"): { scrim: MotionProps; panel: MotionProps } {
  const allowed = useMotionAllowed();
  const wide = useMediaQuery(SHEET_BELOW);
  if (!allowed) return { scrim: REDUCED, panel: REDUCED };
  const k: SurfaceKind = kind === "adaptive" ? (wide ? "dialog" : "sheet") : kind;
  return { scrim: surfaceMotion.scrim, panel: surfaceMotion[k] };
}
