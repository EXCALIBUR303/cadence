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
  /**
   * Sheets, dialogs, the drawer, the thumbnail rail and the PDF search bar (PLAN_V2_MOTION §3).
   * ζ ≈ 0.95: no visible bounce, settled (to 1%) in about PANEL_MS.
   */
  panel: { type: "spring", stiffness: 400, damping: 38, mass: 1 },
} as const satisfies Record<string, Transition>;

/** How long the panel spring takes to settle, in ms. Exits are timed from this. */
export const PANEL_MS = 240;

/**
 * Tweens for things that are *drawn* rather than moved: rules, arcs, checks and
 * progress fills (the "ink" pace, mirrored by --dur-ink / --ease-ink in globals.css),
 * and for opacity-only changes.
 */
export const tweens = {
  ink: { duration: 0.7, ease: [0.16, 1, 0.3, 1] },
  fade: { duration: 0.18, ease: "linear" },
  /** Route changes (lib/route-motion.ts runs them on the view-transition snapshots). */
  route: { duration: 0.28, ease: [0.16, 1, 0.3, 1] },
  /**
   * OCR / extraction progress. The position always comes from real progress reports; this only
   * glides between two reports. Never drive it from a timer.
   */
  scan: { duration: 0.15, ease: "linear" },
} as const satisfies Record<string, Transition>;

export type SpringName = keyof typeof springs;

export const easings = {
  outExpo: [0.16, 1, 0.3, 1],
  inQuart: [0.5, 0, 0.75, 0],
  /** exits: leaves gently, then gets out of the way */
  inCubic: [0.32, 0, 0.67, 0],
  /** fades that must clear quickly (a page handing over to the next) */
  outCubic: [0.33, 1, 0.68, 1],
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

/** The exit for something that entered over `enterMs`: 70% as long, easing in. */
export function exitAfter(enterMs: number): Transition {
  return { duration: (enterMs * EXIT_RATIO) / 1000, ease: easings.inCubic };
}

/** Rule 9 (docs/MOTION.md): nothing that appears or leaves takes longer than this. */
export const SURFACE_MAX_MS = 400;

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

/**
 * Hover/press constants (§C rules 5-6). V3: a card rises 2 px on hover (CSS, `.card-lift`),
 * every control presses to 0.98 on `springs.press`, and the hover transition is 160 ms.
 */
export const interaction = {
  hoverLiftPx: -2,
  smallTileScale: 1.02,
  pressScale: 0.98,
  hoverMs: 160,
} as const;

/**
 * V3 (docs/v3/ARCHITECTURE.md §2.2). Landing-page timelines are written in seconds on these
 * beats; only components/landing/** may animate with GSAP, and it reads the same numbers.
 */
export const stage = { beat: 0.12, phrase: 0.6, scene: 1.2, act: 2.4 } as const;
/** Camera and other big moves. */
export const cinematic = { ease: [0.65, 0, 0.35, 1] } as const;
/** The names GSAP's CustomEase registers for the curves above (components/landing/shared). */
export const gsapEase = { out: "cadence.out", inOut: "cadence.inout", in: "power2.in" } as const;

/** Charts (components/charts/**): they enter once, then tween between values. Never loop. */
export const chart = { enterMs: 700, staggerMs: 30, updateMs: 450, staggerMax: 8 } as const;

/** The Orbit landing: one turn takes a minute, and it settles on `springs.settle`. */
export const orbit = { secondsPerTurn: 60 } as const;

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
