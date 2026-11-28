"use client";

import gsap from "gsap";
import { useCallback, useEffect, useRef, useState } from "react";
import { useEntryCurtain } from "@/components/motion/entry-curtain";
import { useNow } from "@/lib/clock";
import { gsapEase, stage } from "@/lib/motion";
import { useMediaQuery } from "@/lib/use-media-query";
import { useParallax } from "../shared/use-parallax";
import { conceptById } from "../concepts";
import { EnterButton, LandingFrame } from "../shared/landing-frame";
import { useLanding } from "../shared/landing-context";
import { LandingSections } from "../shared/landing-sections";
import { Tagline, taglineIn } from "../shared/tagline";
import { useLandingTimeline } from "../shared/use-landing-timeline";
import { useDestination } from "../shared/use-destination";
import { useOrbitModules } from "../orbit/use-orbit-data";
import { SemesterStage, preloadGate, type StageFrom } from "./semester-stage";
import { SQUARE_DESKTOP, SQUARE_PHONE, SquareDesk, squareDeskIn } from "./square-desk";
import { useDeskData } from "./use-desk-data";

/** How long the desk waits, with no input, before the arch is doodled in the margin. */
export const DOODLE_AFTER_MS = 8000;

/**
 * The idle hint (LANDING-DESK-GATE.md, scene 1): once the intro is over and nobody has touched the
 * page for a while, an arch is drawn once in the notebook's margin. It never moves the page on.
 * Reduced motion: it is simply there.
 */
function useDoodle(scope: React.RefObject<HTMLElement | null>, ready: boolean) {
  const { reduced, done } = useLanding();
  useEffect(() => {
    const root = scope.current;
    if (!root || !ready) return;
    const lines = () => root.querySelectorAll<SVGPathElement>("[data-doodle-line]");
    if (reduced) {
      gsap.set(lines(), { strokeDashoffset: 0 });
      return;
    }
    if (!done) return;
    let t = 0;
    let drawn = false;
    const draw = () => {
      if (drawn) return;
      drawn = true;
      gsap.fromTo(lines(), { strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: 0.9, stagger: 0.25, ease: gsapEase.inOut });
      stop();
    };
    const arm = () => {
      window.clearTimeout(t);
      t = window.setTimeout(draw, DOODLE_AFTER_MS);
    };
    const events = ["pointermove", "pointerdown", "keydown", "wheel", "touchstart"] as const;
    const stop = () => {
      window.clearTimeout(t);
      for (const e of events) window.removeEventListener(e, arm);
    };
    for (const e of events) window.addEventListener(e, arm, { passive: true });
    arm();
    return stop;
  }, [scope, ready, reduced, done]);
}

/**
 * The hero. It waits for the clock to be known (the first client render) before it builds its
 * timeline, so every element the timeline writes already exists; until then the same stage is
 * painted empty, with everything still hidden, at the same size.
 */
function DeskGateHero({ phone }: { phone: boolean }) {
  const now = useNow();
  return <HeroBody key={now ? "ready" : "waiting"} phone={phone} now={now} />;
}

function HeroBody({ phone, now }: { phone: boolean; now: number }) {
  const scope = useRef<HTMLElement>(null);
  const layout = phone ? SQUARE_PHONE : SQUARE_DESKTOP;
  const data = useDeskData(now);
  const modules = useOrbitModules(now);
  const { reduced, done, controls, entry: entryRef } = useLanding();
  const { href } = useDestination();
  const { enter } = useEntryCurtain();
  const [sheet, setSheet] = useState<StageFrom | null>(null);
  const went = useRef(false);
  const clearing = useRef<gsap.core.Timeline | null>(null);

  // If the route keeps this page alive (hidden) and the visitor comes back from the app, the desk
  // is whole again: effects re-run when a hidden page is shown, which is exactly when this is needed.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- resetting local state when the page is shown again
    setSheet(null);
    went.current = false;
    clearing.current?.revert();
    clearing.current = null;
  }, []);
  const fine = useMediaQuery("(hover: hover) and (pointer: fine) and (min-width: 768px)");
  const parallax = useParallax(scope, fine && !reduced && done && !phone);
  const c = conceptById("desk-gate");
  const ready = !!(now && data);
  useDoodle(scope, ready);

  useLandingTimeline(scope, (b) => {
    taglineIn(b, 0);
    squareDeskIn(b, layout, 0);
    b.tl.fromTo("[data-dg-cta]", { opacity: 0, y: 8 }, { opacity: 1, y: 0, duration: stage.phrase, ease: gsapEase.out }, 3.8);
  });

  // "Start your semester" (any Enter on the page): the desk clears, the notebook's page opens
  // into the drawing of the gate, then the iris. Step 3 continues the stage into the 3D gate.
  const begin = useCallback((origin: { x: number; y: number }) => {
    const root = scope.current;
    if (!root || sheet) return;
    controls.current?.skip();
    const nb = root.querySelector("[data-desk='notebook']")?.getBoundingClientRect();
    // the sheet opens out of the notebook when it is on screen, otherwise out of the button pressed
    const seen = nb && nb.bottom > 0 && nb.top < innerHeight;
    const from = seen ? { top: nb.top, left: nb.left, width: nb.width, height: nb.height } : { top: origin.y - 22, left: origin.x - 22, width: 44, height: 44 };
    if (!reduced) {
      const tl = gsap.timeline();
      clearing.current = tl;
      tl.to("[data-desk='books']", { x: 96, opacity: 0, duration: 0.45, ease: gsapEase.in }, 0);
      tl.to("[data-desk='pencil']", { y: 48, opacity: 0, duration: 0.45, ease: gsapEase.in }, 0);
      tl.to("[data-desk='sticky']", { y: -48, opacity: 0, duration: 0.45, ease: gsapEase.in }, 0);
      tl.to("[data-desk='lamp'], [data-mug], [data-dg-cta], [data-word]", { opacity: 0, duration: 0.3, ease: "none" }, 0);
    }
    setSheet(from);
  }, [controls, reduced, sheet]);

  // once the desk has settled, fetch the 3D gate's code while the visitor reads (no WebGL yet)
  useEffect(() => {
    if (!done || reduced) return;
    const w = window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number; cancelIdleCallback?: (n: number) => void };
    if (typeof w.requestIdleCallback === "function") {
      const t = w.requestIdleCallback(preloadGate, { timeout: 2000 });
      return () => w.cancelIdleCallback?.(t);
    }
    const t = window.setTimeout(preloadGate, 800);
    return () => window.clearTimeout(t);
  }, [done, reduced]);

  useEffect(() => {
    entryRef.current = (origin) => begin(origin);
    return () => {
      entryRef.current = null;
    };
  }, [entryRef, begin]);

  // the stage is over: the iris, from the middle of the gate
  const go = useCallback(() => {
    if (went.current) return;
    went.current = true;
    void enter(href, { x: innerWidth / 2, y: innerHeight * 0.45 });
  }, [enter, href]);

  return (
    <section ref={scope} aria-labelledby="concept-title" className="relative mx-auto flex w-full max-w-[1180px] flex-col gap-8 px-5 pb-16 pt-6 sm:px-8 md:pt-10">
      <div className="relative flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
        <div className="relative flex flex-col gap-3">
          <Tagline text={c.tagline} className="max-w-[16ch]" />
        </div>
        <div data-dg-cta data-dg-hide data-engine="gsap" className="relative flex flex-wrap items-center gap-x-6 gap-y-3 md:pb-3">
          <EnterButton size="lg" />
          <a href="#week" className="py-2 text-sm text-text-muted underline-offset-4 transition-colors hover:text-text hover:underline">
            How it works ↓
          </a>
        </div>
      </div>
      <SquareDesk layout={layout} data={data} now={now} parallax={parallax} reduced={reduced} />
      {/* in the tree, not a portal: if the route keeps this page alive but hidden, the stage is hidden with it */}
      {sheet && <SemesterStage from={sheet} reduced={reduced} phone={phone} modules={modules} onDone={go} />}
      <p className="sr-only" aria-live="polite">
        {sheet ? "Opening your semester" : ""}
      </p>
    </section>
  );
}

export function DeskGateLanding() {
  const phone = useMediaQuery("(max-width: 767px)");
  return (
    <LandingFrame concept="desk-gate">
      <DeskGateHero key={phone ? "phone" : "desktop"} phone={phone} />
      <LandingSections />
    </LandingFrame>
  );
}
