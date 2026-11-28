"use client";

import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import { Arch } from "@/components/art/arch";
import { GATE, gateCapability } from "@/lib/landing/gate";
import type { OrbitModule } from "@/lib/landing/orbit";
import { gsapEase } from "@/lib/motion";
import { GatePoster } from "../gate/gate-poster";
import type { GateState } from "../gate/gate-scene";
import { registerGsapPlugins } from "../shared/use-landing-timeline";

registerGsapPlugins();

/** The 3D Campus Gate: its own chunk, fetched after the desk has settled (`preloadGate`), mounted when the stage starts. */
const GateCanvas = dynamic(() => import("../gate/gate-canvas"), { ssr: false });
/** Warm the 3D chunk's download (no WebGL yet): called once the desk is idle. */
export const preloadGate = () => void import("../gate/gate-canvas");

/** The drawing's own box: the Gate poster's viewBox, so the drawing lands exactly on the poster and on the 3D camera's first view. */
const W = 1200;
const H = 675;
/** where the front arch's springing circle sits in that box (Arch is 240 × 300, placed at 420, 64 at 1.5×) */
const ARCH = { cx: 600, cy: 244, r: 144 } as const;
const HORIZON = 428;
/** the middle of the front arch's opening: what the dolly (or the poster's push) goes through */
const THROUGH = { x: 600, y: 380 } as const;
/** how long a click may wait for the 3D scene once the drawing is done, before the poster carries on alone */
export const WAIT_FOR_3D_MS = 1500;

export type StageFrom = { top: number; left: number; width: number; height: number };

/** A point in the drawing's box, in viewport pixels: the drawing is `xMidYMax slice`, like the poster. */
function toScreen(x: number, y: number) {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const s = Math.max(vw / W, vh / H);
  return { x: (vw - W * s) / 2 + x * s, y: vh - H * s + y * s, s };
}

function hasWebGL(): boolean {
  try {
    const c = document.createElement("canvas");
    return !!(c.getContext("webgl2") || c.getContext("webgl"));
  } catch {
    return false;
  }
}

/**
 * Where the 3D scene's first frame puts the front arch's opening, and how to move the drawing so
 * its inner ring lands there: a scale about the drawn ring's centre, then a shift. The 3D numbers
 * are the scene's own (gate-scene: a 9 × 7 wall, opening radius 1.8 springing at 3.8, front face
 * 0.55 in front of `archZ[0]`), seen from `GATE.camera` with a vertical field of view.
 */
function matchTo3d() {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const d = GATE.camera.startZ - (GATE.archZ[0] + 0.55);
  const ppu = vh / 2 / (Math.tan((GATE.camera.fov / 2) * (Math.PI / 180)) * d);
  const target = { x: vw / 2, y: vh / 2 - (3.8 - GATE.camera.height) * ppu, r: 1.8 * ppu };
  const c = toScreen(ARCH.cx, ARCH.cy);
  const k = target.r / (64 * 1.5 * c.s);
  return { k, cx: c.x, cy: c.y, dx: target.x - c.x, dy: target.y - c.y };
}

/** The stones' places on the arch: degrees, counter-clockwise from the right, over the top of the outer ring. */
const STONE_ANGLES = { desktop: [160, 120, 60, 20], phone: [140, 90, 40] } as const;

/**
 * Scene 2 (docs/v3/LANDING-DESK-GATE.md, steps 2 and 3). Seconds after "Start your semester":
 *
 *   0.0 – 0.6  the notebook's page opens out into a sheet of drafting paper that fills the screen
 *              (a clip-path from the notebook's own box)
 *   0.4 – 1.0  the Blueprint's grid: major lines extend (a scale, not a dash), the minor grid fades in
 *   0.8 – 1.4  construction: the horizon, the centre line, the springing line, the compass sweep
 *   1.1 – 2.1  the gate is drawn: the front arch, then the two behind it, the path, the roofline
 *   1.6 – 2.5  the Orbit: four modules (three on a phone) fly out of the arch, circle it once and
 *              settle as stones over it (the visitor's own numbers, or what each part does)
 *   2.0 – 2.5  hatch and paper: the Campus Gate's engraving fades up over the drawing
 *   2.5 –      the 3D gate (if this device runs it, and it is ready, waiting at most 1.5 s): it fades
 *              in from the same view, the light rises and the haze thins, the stones fall away, the
 *              camera dollies through the middle arch and the frame fills with the page colour
 *              (about 1.6 s), then `onDone` (the iris). Otherwise the engraving itself is pushed
 *              through the arch (a scale) and fills, then `onDone`.
 *
 * Esc jumps to `onDone`. Reduced motion: the finished drawing with its stones fades in (0.2 s),
 * holds 0.4 s, then `onDone`; no 3D. Decorative throughout ("Opening your semester" is announced).
 */
export function SemesterStage({ from, reduced, phone, modules, onDone }: { from: StageFrom; reduced: boolean; phone: boolean; modules: OrbitModule[]; onDone: () => void }) {
  const scope = useRef<HTMLDivElement>(null);
  const tls = useRef<gsap.core.Animation[]>([]);
  const done = useRef(false);
  const finish = useRef(onDone);
  const ready3d = useRef(false);
  const failed3d = useRef(false);
  const state = useRef<GateState>({ light: 0, fog: GATE.fog.start, z: GATE.camera.startZ, fov: GATE.camera.fov, drift: 0, lookX: 0, lookY: 0 });
  // decided once, on the client, when the stage mounts
  const [run3d] = useState(() => {
    if (reduced || typeof window === "undefined") return false;
    const q = new URLSearchParams(window.location.search).get("gate");
    return gateCapability({
      reduced,
      webgl: hasWebGL(),
      deviceMemory: (navigator as Navigator & { deviceMemory?: number }).deviceMemory,
      force: q === "poster" || q === "3d" ? q : null,
    }).run3d;
  });
  const stones = modules.filter((m) => m.id !== "study").slice(0, phone ? 3 : 4);
  useEffect(() => {
    finish.current = onDone;
  }, [onDone]);

  const end = () => {
    if (done.current) return;
    done.current = true;
    for (const t of tls.current) t.kill();
    finish.current();
  };

  useGSAP(
    () => {
      const tl = gsap.timeline();
      tls.current.push(tl);
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const inset = `inset(${from.top}px ${Math.max(0, vw - from.left - from.width)}px ${Math.max(0, vh - from.top - from.height)}px ${from.left}px round 10px)`;
      const start = (_i: number, el: Element) => `${el.getAttribute("x1")} ${el.getAttribute("y1")}`;
      const centre = toScreen(ARCH.cx, ARCH.cy);
      const angles = phone ? STONE_ANGLES.phone : STONE_ANGLES.desktop;
      const stoneEls = gsap.utils.toArray<HTMLElement>("[data-stone]");
      // the ring the stones settle on: just outside the arch, but never so wide that a stone leaves the screen
      // (one read of the stones' widths, before anything moves)
      const widths = stoneEls.map((el) => (el.querySelector("[data-stone-card]") as HTMLElement | null)?.offsetWidth ?? 120);
      const R = Math.min(
        (ARCH.r + 44) * centre.s,
        ...angles.map((a, i) => {
          const c = Math.abs(Math.cos((a * Math.PI) / 180));
          return c < 0.05 ? Infinity : (Math.min(centre.x, vw - centre.x) - (widths[i] ?? 120) / 2 - 8) / c;
        }),
      );
      gsap.set("[data-stones]", { left: centre.x, top: centre.y });

      if (reduced) {
        tl.fromTo("[data-stage-sheet]", { opacity: 0 }, { opacity: 1, duration: 0.2, ease: "none" });
        tl.set("[data-stage-sheet]", { clipPath: "inset(0px 0px 0px 0px round 0px)" }, 0);
        tl.set("[data-draw], [data-construct], [data-stage-major]", { strokeDashoffset: 0, scale: 1, opacity: 1 }, 0);
        tl.set("[data-stage-construct-group]", { opacity: 0.35 }, 0);
        tl.set("[data-stage-part]", { opacity: 1 }, 0);
        tl.set("[data-stage-minor], [data-stage-poster], [data-stage-title]", { opacity: 1 }, 0);
        stoneEls.forEach((el, i) => {
          const phi = -angles[i];
          tl.set(el, { rotation: phi, opacity: 1 }, 0);
          tl.set(el.firstElementChild, { x: R, rotation: -phi }, 0);
        });
        tl.fromTo("[data-stones]", { opacity: 0 }, { opacity: 1, duration: 0.2, ease: "none" }, 0);
        tl.to({}, { duration: 0.4 });
        tl.eventCallback("onComplete", end);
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
      // the Orbit: out of the arch, once round it, settled as stones over it (outer turns, inner faces the reader)
      stoneEls.forEach((el, i) => {
        const phi = -angles[i];
        const at = 1.6 + i * 0.08;
        tl.fromTo(el, { rotation: phi + 360, opacity: 0 }, { rotation: phi, opacity: 1, duration: 0.85, ease: gsapEase.out }, at);
        tl.fromTo(el.firstElementChild, { x: 0, rotation: -(phi + 360) }, { x: R, rotation: -phi, duration: 0.85, ease: gsapEase.out }, at);
      });
      // hatch and paper: the finished engraving, and the construction falls back
      tl.fromTo("[data-stage-poster]", { opacity: 0 }, { opacity: 1, duration: 0.5, ease: "none" }, 2.0);
      tl.fromTo("[data-stage-construct-group]", { opacity: 1 }, { opacity: 0.35, duration: 0.5, ease: "none", immediateRender: false }, 2.0);

      // then the gate itself
      const through3d = () => {
        const s = state.current;
        const t = gsap.timeline({ onComplete: end });
        tls.current.push(t);
        // the drawing grows onto the 3D gate's first view as that fades in, so the arches meet
        const m = matchTo3d();
        t.to("[data-stage-sheet]", { x: m.dx, y: m.dy, scale: m.k, transformOrigin: `${m.cx}px ${m.cy}px`, duration: 0.6, ease: gsapEase.inOut }, 0);
        t.to("[data-stones]", { x: m.dx, y: m.dy, duration: 0.6, ease: gsapEase.inOut }, 0);
        t.fromTo("[data-stage-3d]", { opacity: 0 }, { opacity: 1, duration: 0.6, ease: "none" }, 0.1);
        t.fromTo(s, { light: 0 }, { light: GATE.light.noon, duration: 1.0, ease: gsapEase.out }, 0);
        t.fromTo(s, { fog: GATE.fog.start }, { fog: GATE.fog.end, duration: 1.0, ease: gsapEase.out, immediateRender: false }, 0);
        t.to("[data-stones]", { opacity: 0, scale: 0.92, duration: 0.4, ease: "none" }, 0.3);
        t.to(s, { z: GATE.camera.throughZ, fov: GATE.camera.throughFov, duration: 1.4, ease: gsapEase.inOut }, 0.6);
        t.fromTo("[data-stage-fill]", { opacity: 0 }, { opacity: 1, duration: 0.4, ease: "none" }, 1.6);
        t.to({}, { duration: 0 }, 1.8);
      };
      const throughPoster = () => {
        const o = toScreen(THROUGH.x, THROUGH.y);
        const t = gsap.timeline({ onComplete: end });
        tls.current.push(t);
        t.to("[data-stones]", { opacity: 0, duration: 0.3, ease: "none" }, 0);
        t.to("[data-stage-sheet]", { scale: 2.6, transformOrigin: `${o.x}px ${o.y}px`, duration: 1.2, ease: gsapEase.inOut }, 0);
        t.fromTo("[data-stage-fill]", { opacity: 0 }, { opacity: 1, duration: 0.35, ease: "none" }, 0.85);
      };
      tl.eventCallback("onComplete", () => {
        if (done.current) return;
        if (!run3d || failed3d.current) return throughPoster();
        if (ready3d.current) return through3d();
        const t0 = performance.now();
        const poll = window.setInterval(() => {
          if (done.current) return window.clearInterval(poll);
          if (ready3d.current && !failed3d.current) {
            window.clearInterval(poll);
            through3d();
          } else if (failed3d.current || performance.now() - t0 > WAIT_FOR_3D_MS) {
            window.clearInterval(poll);
            throughPoster();
          }
        }, 50);
      });
    },
    { scope, dependencies: [] },
  );

  // Esc: straight to the end (and on into the app)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      end();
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

      {/* the 3D gate: mounted at once so it is warm by the time the drawing is done */}
      {run3d && (
        <div data-stage-3d data-engine="gsap" className="absolute inset-0" style={{ opacity: 0 }}>
          <GateCanvas
            stateRef={state}
            phone={phone}
            running
            onReady={() => {
              ready3d.current = true;
            }}
            onSlow={() => {
              failed3d.current = true;
            }}
            onStats={() => {}}
          />
        </div>
      )}

      {/* the Orbit's stones, over the arch */}
      <div data-stones data-engine="gsap" className="absolute size-0">
        {stones.map((m) => (
          <div key={m.id} data-stone data-engine="gsap" className="absolute left-0 top-0 size-0" style={{ opacity: 0 }}>
            <div data-engine="gsap" className="absolute left-0 top-0 size-0">
              <div data-stone-card className="absolute -translate-x-1/2 -translate-y-1/2 whitespace-nowrap rounded-[6px] border border-stone px-3 py-1.5 text-center shadow-elev-2" style={{ background: "var(--surface-2)" }}>
                <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-text-muted">{m.name}</p>
                {!phone && <p className="max-w-[18ch] truncate text-xs font-medium text-text">{m.headline}</p>}
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* the page colour, for the hand-off to the iris */}
      <div data-stage-fill data-engine="gsap" className="pointer-events-none absolute inset-0 bg-bg" style={{ opacity: 0 }} />
    </div>
  );
}
