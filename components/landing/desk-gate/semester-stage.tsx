"use client";

import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { useEffect, useRef } from "react";
import { Arch } from "@/components/art/arch";
import { GatePoster } from "../gate/gate-poster";
import { gsapEase } from "@/lib/motion";
import { registerGsapPlugins } from "../shared/use-landing-timeline";

registerGsapPlugins();

/** The drawing's own box: the Gate poster's viewBox, so the drawing lands exactly on the poster (and, in step 3, on the 3D view). */
const W = 1200;
const H = 675;
/** where the front arch's springing circle sits in that box (Arch is 240 × 300, placed at 420, 64 at 1.5×) */
const ARCH = { cx: 600, cy: 244, r: 144 } as const;
const HORIZON = 428;

export type StageFrom = { top: number; left: number; width: number; height: number };

/**
 * Scene 2, the first half (docs/v3/LANDING-DESK-GATE.md, step 2). Seconds after "Start your
 * semester":
 *
 *   0.0 – 0.6  the notebook's page opens out into a sheet of drafting paper that fills the screen
 *              (a clip-path from the notebook's own box)
 *   0.4 – 1.0  the Blueprint's grid: major lines extend (a scale, not a dash), the minor grid fades in
 *   0.8 – 1.4  construction: the horizon, the centre line, the springing line, the compass sweep
 *   1.1 – 2.1  the gate is drawn: the front arch, then the two behind it, the path, the roofline
 *   2.0 – 2.5  hatch and paper: the finished engraving (the Gate's poster) fades up over the drawing,
 *              and the construction lines fall back
 *
 * Then `onDone` (step 3 will carry on from here into the Orbit stones and the 3D gate). Esc jumps
 * to the end. Reduced motion: the finished drawing fades in (0.2 s), holds 0.4 s, and goes on.
 * Decorative throughout: the page says "Opening your semester" to assistive technology.
 */
export function SemesterStage({ from, reduced, phone, onDone }: { from: StageFrom; reduced: boolean; phone: boolean; onDone: () => void }) {
  const scope = useRef<HTMLDivElement>(null);
  const tlRef = useRef<gsap.core.Timeline | null>(null);
  const done = useRef(false);
  const finish = useRef(onDone);
  useEffect(() => {
    finish.current = onDone;
  }, [onDone]);

  useGSAP(
    () => {
      const end = () => {
        if (done.current) return;
        done.current = true;
        finish.current();
      };
      const tl = gsap.timeline({ onComplete: end });
      tlRef.current = tl;
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const inset = `inset(${from.top}px ${Math.max(0, vw - from.left - from.width)}px ${Math.max(0, vh - from.top - from.height)}px ${from.left}px round 10px)`;
      const start = (_i: number, el: Element) => `${el.getAttribute("x1")} ${el.getAttribute("y1")}`;

      if (reduced) {
        tl.fromTo("[data-stage-sheet]", { opacity: 0 }, { opacity: 1, duration: 0.2, ease: "none" });
        tl.set("[data-stage-sheet]", { clipPath: "inset(0px 0px 0px 0px round 0px)" }, 0);
        tl.set("[data-draw], [data-construct], [data-stage-major]", { strokeDashoffset: 0, scale: 1, opacity: 1 }, 0);
        tl.set("[data-stage-construct-group]", { opacity: 0.35 }, 0);
        tl.set("[data-stage-part]", { opacity: 1 }, 0);
        tl.set("[data-stage-minor], [data-stage-poster], [data-stage-title]", { opacity: 1 }, 0);
        tl.to({}, { duration: 0.4 });
        return;
      }

      // the page opens out into the sheet
      tl.fromTo("[data-stage-sheet]", { clipPath: inset, opacity: 1 }, { clipPath: "inset(0px 0px 0px 0px round 0px)", duration: 0.6, ease: gsapEase.inOut }, 0);
      // the grid
      tl.fromTo('[data-stage-major="x"]', { scaleY: 0, svgOrigin: start }, { scaleY: 1, svgOrigin: start, duration: 0.4, stagger: 0.012, ease: "none" }, 0.4);
      tl.fromTo('[data-stage-major="y"]', { scaleX: 0, svgOrigin: start }, { scaleX: 1, svgOrigin: start, duration: 0.4, stagger: 0.012, ease: "none" }, 0.55);
      tl.fromTo("[data-stage-minor]", { opacity: 0 }, { opacity: 1, duration: 0.5, ease: "none" }, 0.5);
      // construction: straight lines extend; the compass sweeps
      tl.set("[data-stage-construct-group]", { opacity: 1 }, 0.8);
      tl.fromTo("[data-construct='h']", { scaleX: 0, svgOrigin: start }, { scaleX: 1, svgOrigin: start, duration: 0.5, stagger: 0.1, ease: gsapEase.inOut }, 0.8);
      tl.fromTo("[data-construct='v']", { scaleY: 0, svgOrigin: start }, { scaleY: 1, svgOrigin: start, duration: 0.5, ease: gsapEase.inOut }, 0.85);
      tl.fromTo("[data-construct='arc']", { strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: 0.6, ease: gsapEase.inOut }, 0.95);
      // the gate, front to back, then the path and the roofline
      tl.set("[data-arch='0']", { opacity: 1 }, 1.1);
      tl.set("[data-arch='1'], [data-arch='2']", { opacity: 1 }, 1.45);
      tl.set("[data-stage-path]", { opacity: 1 }, 1.6);
      tl.fromTo("[data-arch='0'] [data-draw]", { strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: 0.55, stagger: 0.06, ease: gsapEase.out }, 1.1);
      tl.fromTo("[data-arch='1'] [data-draw], [data-arch='2'] [data-draw]", { strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: 0.45, stagger: 0.03, ease: gsapEase.out }, 1.45);
      tl.fromTo("[data-stage-path] [data-draw]", { strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: 0.5, stagger: 0.04, ease: gsapEase.out }, 1.6);
      if (!phone) tl.fromTo("[data-stage-title]", { opacity: 0 }, { opacity: 1, duration: 0.4, ease: "none" }, 1.6);
      // hatch and paper: the finished engraving, and the construction falls back
      tl.fromTo("[data-stage-poster]", { opacity: 0 }, { opacity: 1, duration: 0.5, ease: "none" }, 2.0);
      tl.fromTo("[data-stage-construct-group]", { opacity: 1 }, { opacity: 0.35, duration: 0.5, ease: "none", immediateRender: false }, 2.0);
    },
    { scope, dependencies: [] },
  );

  // Esc: straight to the end (and on into the app)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      tlRef.current?.progress(1);
    };
    window.addEventListener("keydown", onKey, { capture: true });
    return () => window.removeEventListener("keydown", onKey, { capture: true });
  }, []);

  const xs: number[] = [];
  const ys: number[] = [];
  for (let x = 0; x <= W; x += 40) xs.push(x);
  for (let y = 0; y <= H; y += 40) ys.push(y);
  const p = { pathLength: 1, strokeDasharray: 1, strokeDashoffset: 1 };

  return (
    <div ref={scope} data-semester-stage className="fixed inset-0 z-[60]" aria-hidden>
      <div data-stage-sheet data-engine="gsap" className="absolute inset-0 overflow-hidden text-stone" style={{ background: "var(--surface-1)", opacity: 0, clipPath: "inset(50% 50% 50% 50%)" }}>
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMax slice" className="absolute inset-0 size-full" fill="none" stroke="currentColor" strokeLinecap="round">
          <defs>
            <pattern id="stage-minor" width={8} height={8} patternUnits="userSpaceOnUse">
              <path d="M8 0H0V8" stroke="var(--stone-faint)" strokeWidth={0.5} />
            </pattern>
          </defs>
          {/* the grid */}
          <rect data-stage-minor data-engine="gsap" width={W} height={H} fill="url(#stage-minor)" stroke="none" opacity={0} />
          <g stroke="var(--stone-faint)" strokeWidth={1}>
            {xs.map((x) => (
              <line key={`x${x}`} data-stage-major="x" data-engine="gsap" x1={x} y1={0} x2={x} y2={H} />
            ))}
            {ys.map((y) => (
              <line key={`y${y}`} data-stage-major="y" data-engine="gsap" x1={0} y1={y} x2={W} y2={y} />
            ))}
          </g>
          {/* construction */}
          <g data-stage-construct-group data-engine="gsap" strokeWidth={0.8} strokeDasharray="6 4" opacity={0}>
            <line data-construct="h" data-engine="gsap" x1={0} y1={HORIZON} x2={W} y2={HORIZON} />
            <line data-construct="h" data-engine="gsap" x1={360} y1={ARCH.cy} x2={840} y2={ARCH.cy} />
            <line data-construct="v" data-engine="gsap" x1={ARCH.cx} y1={24} x2={ARCH.cx} y2={H} />
            <circle data-construct="arc" data-engine="gsap" cx={ARCH.cx} cy={ARCH.cy} r={ARCH.r} pathLength={1} strokeDasharray={1} strokeDashoffset={1} strokeWidth={0.8} />
            <circle cx={ARCH.cx} cy={ARCH.cy} r={3} fill="currentColor" stroke="none" />
          </g>
          {/* the path leading in and the horizon's roofline, as on the poster */}
          <g data-stage-path data-stage-part data-engine="gsap" strokeWidth={0.9} opacity={0}>
            <path data-draw data-engine="gsap" d="M560 428L250 675" {...p} />
            <path data-draw data-engine="gsap" d="M640 428L950 675" {...p} />
            <path data-draw data-engine="gsap" d="M572 428L440 675M628 428L760 675" {...p} strokeWidth={0.6} />
            <path
              data-draw
              data-engine="gsap"
              d="M0 428V398h46l14-26 14 26h52V384h38v-18l22-16 22 16v18h42v30h46l12-22 12 22h60v-26h34l18-20 18 20h30v26h210v-30h40l16-22 16 22h40v-16h32v-22l20-14 20 14v22h40l12-18 12 18h58v34h120v-24l16-16 16 16v24H1200"
              {...p}
              strokeWidth={0.7}
            />
          </g>
          {/* the three arches, placed exactly as on the poster */}
          <g data-arch="0" data-stage-part data-engine="gsap" opacity={0}>
            <Arch x={420} y={64} width={360} height={450} draw />
          </g>
          <g data-arch="1" data-stage-part data-engine="gsap" opacity={0}>
            <Arch x={512} y={254} width={175} height={219} draw />
          </g>
          <g data-arch="2" data-stage-part data-engine="gsap" opacity={0}>
            <Arch x={557} y={324} width={85} height={106} draw />
          </g>
        </svg>
        {/* the title block, in the sheet's corner (outside the drawing, so no crop ever cuts it) */}
        {!phone && (
          <div data-stage-title data-engine="gsap" className="absolute bottom-6 right-6 border border-stone font-mono text-[11px] uppercase tracking-[0.14em] text-stone" style={{ opacity: 0, background: "var(--surface-1)" }}>
            <p className="border-b border-stone px-3 py-1.5">Cadence · The Gate</p>
            <p className="px-3 py-1.5">Elevation · Sheet 2 of 2</p>
          </div>
        )}
        {/* hatch and paper: the finished engraving, in the same box */}
        <div data-stage-poster data-engine="gsap" className="absolute inset-0" style={{ opacity: 0 }}>
          <GatePoster className="absolute inset-0 size-full" />
        </div>
      </div>
    </div>
  );
}
