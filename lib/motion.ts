/**
 * Cadence motion language — blueprint §G4.
 * Springs for anything the user touches; tweens for anything the system does.
 * Duration/easing tweens are mirrored as CSS variables in app/globals.css.
 */
import type { Transition } from "motion/react";

export const springs = {
  /** buttons, chips, toggles, press feedback */
  snappy: { type: "spring", stiffness: 420, damping: 32, mass: 1 },
  /** cards, panels, layout changes, Pulse expand */
  smooth: { type: "spring", stiffness: 260, damping: 30, mass: 1 },
  /** onboarding flights, hero reveals */
  gentle: { type: "spring", stiffness: 160, damping: 24, mass: 1 },
  /** rows and cards landing after a reflow: critically damped, no bounce */
  settle: { type: "spring", stiffness: 340, damping: 34, mass: 0.9 },
  /** press / scale feedback */
  press: { type: "spring", stiffness: 600, damping: 30 },
} as const satisfies Record<string, Transition>;

/**
 * Tweens for things that are *drawn* rather than moved: rules, arcs, checks and
 * progress fills (the "ink" pace, mirrored by --dur-ink / --ease-ink in globals.css),
 * and for opacity-only changes.
 */
export const tweens = {
  ink: { duration: 0.7, ease: [0.16, 1, 0.3, 1] },
  fade: { duration: 0.18, ease: "linear" },
} as const satisfies Record<string, Transition>;

export type SpringName = keyof typeof springs;

export const easings = {
  outExpo: [0.16, 1, 0.3, 1],
  inQuart: [0.5, 0, 0.75, 0],
  inOut: [0.65, 0, 0.35, 1],
} as const;

/** seconds (Motion uses seconds) */
export const durations = {
  micro: 0.13,
  ui: 0.24,
  screen: 0.4,
  hero: 0.9,
  ambient: 4,
} as const;

/** Exits run at ~0.7x the enter duration. */
export const EXIT_RATIO = 0.7;

/** Stagger: 30-40ms per item, max 8 items staggered, the rest appear together. */
export const STAGGER_MS = 35;
export const STAGGER_MAX = 8;

export function staggerDelay(index: number): number {
  return (Math.min(index, STAGGER_MAX) * STAGGER_MS) / 1000;
}

/** Entrance sequences (Today): 40 ms per item, at most 8 items staggered, the rest land together. */
export const ENTRANCE_STAGGER_MS = 40;
export const ENTRANCE_STAGGER_MAX = 8;

export function entranceDelay(index: number): number {
  return (Math.min(index, ENTRANCE_STAGGER_MAX) * ENTRANCE_STAGGER_MS) / 1000;
}

/** Hover/press constants (§C rules 5-6) */
export const interaction = {
  hoverLiftPx: -2,
  smallTileScale: 1.02,
  pressScale: 0.97,
} as const;

/**
 * Reduced-motion substitute: transforms land instantly, opacity (and other
 * non-transform values) get a short linear fade. Nothing travels.
 */
export const reducedTransition: Transition = {
  duration: 0.12,
  ease: "linear",
  x: { duration: 0 },
  y: { duration: 0 },
  scale: { duration: 0 },
  rotate: { duration: 0 },
};
