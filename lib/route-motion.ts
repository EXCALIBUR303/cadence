/**
 * Page transitions (PLAN_V2_MOTION §3). Every route change is a React view transition: the
 * old page and the new one are snapshots, and this file decides how each moves.
 *
 *   deeper   Subjects → a subject → … : the new page comes in from the right
 *   back     the reverse: it comes in from the left
 *   side     between the top-level tabs (Today / Subjects / Schedule): a crossfade
 *   study-in the page dims to the paper, then the PDF fades up. No slide
 *   study-out the reverse: the PDF fades down, then the page comes back up
 *   none     onboarding's hand-off, the root gate's redirect, the landing (or a concept) into the
 *            app (EntryCurtain covers the screen): an instant swap
 *   (into the landing, and the V2 landing in and out: a crossfade, "side")
 *
 * Pure apart from `playRoute`, which only touches the snapshots it is given. Reduced motion is
 * the caller's job (it skips `playRoute`, so the swap is instant).
 */
import { EXIT_RATIO, easings, tweens } from "@/lib/motion";

export type RouteMove = "deeper" | "back" | "side" | "study-in" | "study-out" | "none";

type Place = { kind: "tab" | "subject" | "study" | "onboarding" | "welcome" | "gate" | "other"; depth: number };

/** Where a path sits in the app's map: its kind, and how deep it is below the tabs. */
export function placeOf(pathname: string): Place {
  const parts = pathname.split("?")[0].split("/").filter(Boolean);
  if (parts.length === 0) return { kind: "gate", depth: 0 };
  if (parts[0] === "welcome") return { kind: "welcome", depth: 0 };
  if (parts[0] === "onboarding") return { kind: "onboarding", depth: 0 };
  if (parts[0] === "subjects" && parts[2] === "study") return { kind: "study", depth: 2 };
  // focus mode is the same kind of room as Study: the page dims to the paper going in, and comes back going out
  if (parts[0] === "focus") return { kind: "study", depth: 2 };
  if (parts[0] === "subjects" && parts.length >= 2) return { kind: "subject", depth: 1 };
  if (parts.length === 1 && ["today", "subjects", "schedule", "progress"].includes(parts[0])) return { kind: "tab", depth: 0 };
  return { kind: "other", depth: Math.max(0, parts.length - 1) };
}

/**
 * A landing that hands over to the app through EntryCurtain: the landing at `/welcome` (the
 * Desk → Gate since V3) and the concepts (`/welcome/gate` …). Not the V2 landing, kept at
 * `/welcome/v2`, which crossfades into onboarding.
 */
export function isConceptPath(pathname: string): boolean {
  const parts = pathname.split("?")[0].split("/").filter(Boolean);
  return parts[0] === "welcome" && parts[1] !== "v2";
}

export function routeMove(from: string, to: string): RouteMove {
  if (from === to) return "none";
  const a = placeOf(from);
  const b = placeOf(to);
  // the root gate only decides where to go: whatever it shows first appears at once
  if (a.kind === "gate") return "none";
  // a concept landing hands over to the app through EntryCurtain, which covers the screen:
  // the route's own transition must not run as well (docs/v3/ARCHITECTURE.md §2.3.4)
  if (isConceptPath(from) && b.kind !== "welcome") return "none";
  // into and out of the landing page: a crossfade (its dial flies into onboarding's wordmark)
  if (a.kind === "welcome" || b.kind === "welcome") return "side";
  if (a.kind === "onboarding" || b.kind === "onboarding") return "none";
  if (b.kind === "study" && a.kind !== "study") return "study-in";
  if (a.kind === "study" && b.kind !== "study") return "study-out";
  if (b.depth > a.depth) return "deeper";
  if (b.depth < a.depth) return "back";
  return "side";
}

/** How far the pages travel, in px. Small on purpose: direction, not distance. */
export const ROUTE_SHIFT = { side: { out: 6, in: 8 }, depth: { out: 12, in: 24 } } as const;

const ENTER_MS = tweens.route.duration * 1000; // 280
const EXIT_MS = Math.round(ENTER_MS * EXIT_RATIO); // 196
/**
 * The arriving page waits this long, so the two pages hand over instead of double-exposing.
 * The leaving one front-loads its fade (ease-out): by then it is already mostly gone.
 */
export const ROUTE_HANDOFF_MS = 70;
const css = (b: readonly number[]) => `cubic-bezier(${b.join(", ")})`;
const OUT = css(easings.outExpo);
const FADE = css(easings.outCubic);
const IN = css(easings.inCubic);

export type RouteFrames = { keyframes: Keyframe[]; options: KeyframeAnimationOptions };

/**
 * The animation for one side of a route change, or null for none. `old` is the page leaving,
 * `new` the page arriving. Everything is opacity and transform only, and every move finishes
 * within 400 ms (docs/MOTION.md rule 9).
 */
export function routeFrames(move: RouteMove, side: "old" | "new"): RouteFrames | null {
  const shift = (axis: "X" | "Y", px: number) => `translate${axis}(${px}px)`;
  switch (move) {
    case "side":
      return side === "old"
        ? { keyframes: [{ opacity: 1, transform: "none" }, { opacity: 0, transform: shift("Y", -ROUTE_SHIFT.side.out) }], options: { duration: EXIT_MS, easing: FADE } }
        : { keyframes: [{ opacity: 0, transform: shift("Y", ROUTE_SHIFT.side.in) }, { opacity: 1, transform: "none" }], options: { duration: ENTER_MS, delay: ROUTE_HANDOFF_MS, easing: OUT } };
    case "deeper":
    case "back": {
      const dir = move === "deeper" ? 1 : -1; // deeper: the new page comes from the right
      return side === "old"
        ? { keyframes: [{ opacity: 1, transform: "none" }, { opacity: 0, transform: shift("X", -dir * ROUTE_SHIFT.depth.out) }], options: { duration: EXIT_MS, easing: FADE } }
        : { keyframes: [{ opacity: 0, transform: shift("X", dir * ROUTE_SHIFT.depth.in) }, { opacity: 1, transform: "none" }], options: { duration: ENTER_MS, delay: ROUTE_HANDOFF_MS, easing: OUT } };
    }
    case "study-in":
      // lights going down (180 ms), then the PDF fades up (220 ms): 380 ms in all
      return side === "old"
        ? { keyframes: [{ opacity: 1 }, { opacity: 0 }], options: { duration: 180, easing: IN } }
        : { keyframes: [{ opacity: 0 }, { opacity: 1 }], options: { duration: 220, delay: 160, easing: OUT } };
    case "study-out":
      return side === "old"
        ? { keyframes: [{ opacity: 1 }, { opacity: 0 }], options: { duration: 150, easing: FADE } }
        : { keyframes: [{ opacity: 0 }, { opacity: 1 }], options: { duration: 240, delay: 110, easing: OUT } };
    case "none":
      return null;
  }
}

/** The bit of React's ViewTransitionInstance this needs (its pseudo-element handles). */
type Snapshot = { animate: (keyframes: Keyframe[], options: KeyframeAnimationOptions) => Animation };

/** Run one side of `move` on a view-transition snapshot. */
export function playRoute(snapshot: Snapshot, move: RouteMove, side: "old" | "new"): Animation | null {
  const f = routeFrames(move, side);
  return f ? snapshot.animate(f.keyframes, { ...f.options, fill: "both" }) : null;
}

/* ---- the move in flight -------------------------------------------------------------------
   The shell works out the move when the path changes (during the commit, before the browser
   builds the transition), and each page's snapshot reads it when React hands it over. The
   attribute on <html> is for CSS and end-to-end tests. */

let current: RouteMove = "none";

export function setRouteMove(move: RouteMove) {
  current = move;
  document.documentElement.dataset.routeMove = move;
}

export function currentRouteMove(): RouteMove {
  return current;
}
