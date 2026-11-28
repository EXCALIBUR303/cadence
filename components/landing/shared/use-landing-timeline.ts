"use client";

import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { CustomEase } from "gsap/CustomEase";
import { useEffect, useState, type RefObject } from "react";
import { useLanding } from "./landing-context";

/**
 * GSAP runs the landing timelines (docs/v3/ARCHITECTURE.md §2.1): this is the only place the app
 * sets GSAP up. The two CustomEases mirror the app's own curves (`gsapEase` in lib/motion.ts).
 */
let registered = false;
function register() {
  if (registered) return;
  gsap.registerPlugin(useGSAP, CustomEase);
  CustomEase.create("cadence.out", "0.16, 1, 0.3, 1");
  CustomEase.create("cadence.inout", "0.65, 0, 0.35, 1");
  registered = true;
}

/** Register more GSAP plugins (DrawSVG, SplitText …) for a concept; safe to call again. */
export function registerGsapPlugins(...plugins: object[]) {
  register();
  gsap.registerPlugin(...plugins);
}

export type TimelineBuild = {
  gsap: typeof gsap;
  /** the paused master timeline; add tweens to it */
  tl: gsap.core.Timeline;
  /** a phone or a touch screen: no parallax, no pointer-following, no ambient motion (§2.3.7) */
  phone: boolean;
  /** reduced motion: the timeline is jumped to its end state, so build the final composition */
  reduced: boolean;
  /** the scope element, for APIs that take elements rather than selector text (SplitText) */
  root: HTMLElement | null;
};

/**
 * Builds a landing's intro as one GSAP timeline, scoped to `scope`, and hands the frame its
 * controls (Skip intro, Replay, Esc).
 *
 * - Normal: the timeline plays from the first paint.
 * - Reduced motion (OS, Cadence's switch or `?motion=reduced`): the timeline jumps to its end,
 *   so the final composition is on screen at once, and the page fades in over 200 ms.
 * - Everything the timeline animates must carry `data-engine="gsap"`; Motion is never put on it.
 *
 * `build` receives `{ gsap, tl, phone, reduced }`; matchMedia reverts everything when the
 * breakpoint, the reduced flag or the component changes.
 */
export function useLandingTimeline(scope: RefObject<HTMLElement | null>, build: (b: TimelineBuild) => void, opts: { onSkip?: () => void } = {}) {
  const { reduced, register: registerControls, setDone } = useLanding();
  register();
  // Build once the page has mounted. During hydration `reduced` is still the server's answer
  // (false); building then and again a moment later left the second build recording the first
  // one's half-rendered start state, which a revert later put back (the tagline stuck 70 % low
  // under reduced motion). Until then the parts are hidden by the stylesheet, as while playing.
  const [mounted, setMounted] = useState(false);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- one render after hydration, on purpose
  useEffect(() => setMounted(true), []);

  useGSAP(
    () => {
      if (!mounted) return;
      const mm = gsap.matchMedia();
      // matchMedia only runs the function when at least one named condition matches, so `all`
      // keeps it running on a desktop; `phone` changes re-run it
      mm.add({ all: "all", phone: "(max-width: 767px), (pointer: coarse)" }, (ctx) => {
        const phone = !!ctx.conditions?.phone;
        setDone(false);
        const tl = gsap.timeline({ paused: true, onComplete: () => setDone(true) });
        build({ gsap, tl, phone, reduced, root: scope.current });
        if (reduced) {
          tl.progress(1, true);
          setDone(true);
          if (scope.current) gsap.fromTo(scope.current, { opacity: 0 }, { opacity: 1, duration: 0.2, ease: "none", clearProps: "opacity" });
        } else {
          tl.play(0);
        }
        registerControls({
          skip: () => {
            // a seek does not fire onComplete unless events are allowed, so say so ourselves
            tl.progress(1, false);
            opts.onSkip?.();
            setDone(true);
          },
          replay: () => {
            setDone(false);
            tl.restart();
          },
        });
        return () => registerControls(null);
      });
      return () => mm.revert();
    },
    { scope, dependencies: [reduced, mounted], revertOnUpdate: true },
  );
}
