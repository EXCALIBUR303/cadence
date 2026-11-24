"use client";

import gsap from "gsap";
import { SplitText } from "gsap/SplitText";
import dynamic from "next/dynamic";
import { useCallback, useEffect, useRef, useState, type MouseEvent } from "react";
import { Backdrop } from "@/components/art/backdrop";
import { useEntryCurtain } from "@/components/motion/entry-curtain";
import { GATE, driftAmount, gateCapability } from "@/lib/landing/gate";
import { conceptById } from "../concepts";
import { LandingFrame } from "../shared/landing-frame";
import { useLanding } from "../shared/landing-context";
import { LandingSections } from "../shared/landing-sections";
import { useAmbient } from "../shared/use-ambient";
import { useDestination } from "../shared/use-destination";
import { registerGsapPlugins, useLandingTimeline } from "../shared/use-landing-timeline";
import { useMediaQuery } from "@/lib/use-media-query";
import { GatePoster } from "./gate-poster";
import type { GateState, GateStats } from "./gate-scene";

registerGsapPlugins(SplitText);

/** The 3D chunk: loaded after first paint, never on the server. */
const GateCanvas = dynamic(() => import("./gate-canvas"), { ssr: false });

type Mode = "poster" | "loading" | "3d";

function hasWebGL(): boolean {
  try {
    const c = document.createElement("canvas");
    return !!(c.getContext("webgl2") || c.getContext("webgl"));
  } catch {
    return false;
  }
}

/**
 * The Campus Gate's first screen (docs/v3/ARCHITECTURE.md §5.1). The poster engraving and the text
 * are painted first; when the device can take it, the 3D chunk loads after first paint, the scene
 * fades in over the poster from the page colour, the light rises and the haze thins; the wordmark
 * rises letter by letter, then the tagline and Enter. Enter dollies the camera through the middle
 * arch and hands over to the iris curtain. Reduced motion, no WebGL, low memory or a slow device:
 * the poster stays (and with it the wordmark, tagline and Enter).
 */
function GateHero({ phone }: { phone: boolean }) {
  const scope = useRef<HTMLElement>(null);
  const ctaWrap = useRef<HTMLDivElement>(null);
  const { reduced, done } = useLanding();
  const { href } = useDestination();
  const { enter } = useEntryCurtain();
  const [mode, setMode] = useState<Mode>("poster");
  const [reason, setReason] = useState<string>("");
  const [calls, setCalls] = useState<number | null>(null);
  const [entering, setEntering] = useState(false);
  const went = useRef(false);
  const forced = useRef(false);
  const c = conceptById("gate");
  // GSAP owns this object; the scene reads it every frame
  const state = useRef<GateState>({ light: 0, fog: GATE.fog.start, z: GATE.camera.startZ, fov: GATE.camera.fov, drift: 0, lookX: 0, lookY: 0 });
  const sceneTl = useRef<gsap.core.Timeline | null>(null);
  const driftTween = useRef<gsap.core.Tween | null>(null);
  const ambient = useAmbient(ctaWrap);

  // after first paint, decide whether the 3D scene may run, and only then fetch it
  useEffect(() => {
    if (reduced) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- a client-only capability decision, made once the page has painted
      setReason("reduced");
      return;
    }
    const q = new URLSearchParams(window.location.search).get("gate");
    forced.current = q === "3d";
    const verdict = gateCapability({
      reduced,
      webgl: hasWebGL(),
      deviceMemory: (navigator as Navigator & { deviceMemory?: number }).deviceMemory,
      force: q === "poster" || q === "3d" ? q : null,
    });
    if (!verdict.run3d) {
      setReason(verdict.reason ?? "");
      return;
    }
    const w = window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number; cancelIdleCallback?: (n: number) => void };
    if (typeof w.requestIdleCallback === "function") {
      const t = w.requestIdleCallback(() => setMode("loading"), { timeout: 600 });
      return () => w.cancelIdleCallback?.(t);
    }
    const t = window.setTimeout(() => setMode("loading"), 250);
    return () => window.clearTimeout(t);
  }, [reduced]);

  const fallBack = useCallback((why: string) => {
    sceneTl.current?.kill();
    driftTween.current?.kill();
    setReason(why);
    setMode("poster");
    gsap.set(["[data-gate-poster]"], { opacity: 1 });
  }, []);

  // the page's own part of the intro: the wordmark rises letter by letter, then the tagline and Enter
  useLandingTimeline(
    scope,
    ({ tl, root, gsap: g }) => {
      const mark = g.utils.toArray<HTMLElement>("[data-gate-wordmark]", root);
      const split = SplitText.create(mark, { type: "chars", aria: "none" });
      tl.fromTo(split.chars, { yPercent: 45, opacity: 0 }, { yPercent: 0, opacity: 1, duration: 0.6, stagger: 0.04, ease: "cadence.out" }, 0.6);
      tl.fromTo("[data-gate-tag], [data-gate-cta]", { opacity: 0, y: 12 }, { opacity: 1, y: 0, duration: 0.4, stagger: 0.1, ease: "cadence.out" }, 1.8);
    },
    {
      onSkip: () => {
        sceneTl.current?.progress(1, true);
      },
    },
  );

  // when the scene is up: the poster hands over to it, the light rises, the haze thins, then the idle drift
  const onReady = useCallback(() => {
    setMode("3d");
    const s = state.current;
    const tl = gsap.timeline();
    tl.fromTo("[data-gate-poster]", { opacity: 1 }, { opacity: 0, duration: 0.8, ease: "none" }, 0);
    tl.fromTo("[data-gate-canvas]", { opacity: 0 }, { opacity: 1, duration: 0.8, ease: "none" }, 0);
    tl.fromTo(s, { light: 0 }, { light: GATE.light.noon, duration: 1.2, ease: "cadence.out" }, 0.2);
    tl.fromTo(s, { fog: GATE.fog.start }, { fog: GATE.fog.end, duration: 1.2, ease: "cadence.out", immediateRender: false }, 0.2);
    sceneTl.current = tl;
    driftTween.current = gsap.to(s, { drift: driftAmount(phone), duration: GATE.drift.seconds, ease: "sine.inOut", yoyo: true, repeat: -1, delay: 2.2 });
  }, [phone]);

  // the idle loop pauses with the page: hidden tab, off screen, pointer on Enter
  useEffect(() => {
    const t = driftTween.current;
    if (!t) return;
    if (ambient || entering) t.resume();
    else t.pause();
  }, [ambient, entering, mode]);
  useEffect(() => () => void (driftTween.current?.kill(), sceneTl.current?.kill()), []);

  // pointer look (desktop, full motion)
  const fine = useMediaQuery("(hover: hover) and (pointer: fine) and (min-width: 768px)");
  useEffect(() => {
    const el = scope.current;
    if (!el || !fine || phone || reduced || mode !== "3d") return;
    const move = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      state.current.lookX = Math.max(-1, Math.min(1, ((e.clientX - r.left) / r.width) * 2 - 1));
      state.current.lookY = Math.max(-1, Math.min(1, ((e.clientY - r.top) / r.height) * 2 - 1));
    };
    const leave = () => {
      state.current.lookX = 0;
      state.current.lookY = 0;
    };
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerleave", leave);
    return () => {
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerleave", leave);
    };
  }, [fine, phone, reduced, mode]);

  // Enter: dolly through the middle arch, fill with the page colour, hand over to the iris
  const onEnter = (e: MouseEvent<HTMLAnchorElement>) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    if (went.current) return;
    went.current = true;
    const origin = e.detail === 0 ? { x: window.innerWidth / 2, y: window.innerHeight / 2 } : { x: e.clientX, y: e.clientY };
    if (reduced || mode !== "3d") return void enter(href, origin);
    setEntering(true);
    const s = state.current;
    driftTween.current?.pause();
    const tl = gsap.timeline();
    tl.to("[data-gate-wordmark], [data-gate-tag], [data-gate-cta]", { opacity: 0, duration: 0.3, ease: "none" }, 0);
    tl.to(s, { z: GATE.camera.throughZ, fov: GATE.camera.throughFov, duration: 1.4, ease: "cadence.inout" }, 0);
    tl.to("[data-gate-fill]", { opacity: 1, duration: 0.4, ease: "none" }, 1.0);
    tl.call(() => void enter(href, origin), [], 1.0);
  };

  // coming back to a kept-alive page: start from the top
  useEffect(() => {
    went.current = false;
  }, []);

  return (
    <section ref={scope} aria-labelledby="concept-title" data-gate={mode} data-gate-reason={reason || undefined} data-gate-calls={calls ?? undefined} className="relative isolate mx-auto flex min-h-[min(88dvh,760px)] w-full max-w-[1280px] flex-col justify-end overflow-hidden px-5 pb-12 pt-10 sm:px-8 md:rounded-panel">
      {/* the stage: poster first, the 3D scene over it, a fill in the page colour for the hand-off */}
      <div className="absolute inset-0 -z-10 bg-bg">
        <Backdrop slot="gate" className="hidden" />
        <GatePoster className="absolute inset-0 size-full" />
        {mode !== "poster" && !reduced && (
          <div data-gate-canvas data-engine="gsap" className="absolute inset-0 opacity-0">
            <GateCanvas
              stateRef={state}
              phone={phone}
              running={ambient || entering || mode === "loading"}
              onReady={onReady}
              onSlow={() => (forced.current ? undefined : fallBack("slow"))}
              onStats={(s: GateStats) => setCalls(s.calls)}
            />
          </div>
        )}
        <div data-gate-fill aria-hidden className="pointer-events-none absolute inset-0 bg-bg opacity-0" />
      </div>

      <div className="relative z-10 flex flex-col items-center gap-5 text-center md:gap-7">
        <p data-gate-wordmark aria-hidden data-engine="gsap" className="font-display text-[clamp(4.5rem,16vw,12rem)] leading-[0.9] tracking-[-0.03em]" style={{ fontWeight: 400 }}>
          Cadence<span style={{ color: "var(--accent-terracotta)" }}>.</span>
        </p>
        <h1 id="concept-title" data-gate-tag data-engine="gsap" className="type-section" aria-label={c.tagline}>
          {c.tagline}
        </h1>
        <div ref={ctaWrap} data-gate-cta data-engine="gsap" className="flex flex-wrap items-center justify-center gap-x-6 gap-y-3">
          <a
            href={href}
            data-enter
            onClick={onEnter}
            className="inline-flex min-h-12 items-center justify-center whitespace-nowrap rounded-pill px-9 text-base font-medium shadow-elev-2 transition-[filter,transform] hover:brightness-105 active:scale-[0.98]"
            style={{ background: "var(--accent-terracotta)", color: "var(--accent-fg)" }}
          >
            Enter
          </a>
          <a href="#week" className="py-2 text-sm text-text-muted underline-offset-4 transition-colors hover:text-text hover:underline">
            How it works ↓
          </a>
        </div>
      </div>
      <span className="sr-only" aria-live="polite" data-gate-status>
        {done && mode === "3d" ? "" : ""}
      </span>
    </section>
  );
}

export function GateLanding() {
  const phone = useMediaQuery("(max-width: 767px)");
  return (
    <LandingFrame concept="gate">
      <GateHero key={phone ? "phone" : "desktop"} phone={phone} />
      <LandingSections />
    </LandingFrame>
  );
}
