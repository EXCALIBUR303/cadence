"use client";

import { useEffect, useRef } from "react";
import { useMotionAllowed } from "@/lib/use-motion-allowed";
import { DOT, dotGlow } from "@/lib/welcome/dot-glow";

const SIZE = DOT.reach * 2 + DOT.gap; // the canvas only ever covers the glow

/**
 * The landing page's dots (PLAN_V2_MOTION §6). The lattice itself is the app's: the CSS dots on
 * <body> (globals.css), which scroll with the page and cost nothing. This canvas draws only the
 * glow, on a small square that follows the mouse: within 120 px the dots brighten and grow.
 *
 * Why a small canvas, not a full-window one: a fixed full-window canvas is a GPU layer that
 * everything painted above it has to be promoted over (MotionScore measured 337 MB of textures).
 * This one is 264 px square and hidden whenever the mouse is still.
 *
 * Frames run only while the mouse moves and stop 300 ms after (the glow fades over those 300 ms):
 * no idle loop. Touch and reduced motion get no canvas at all.
 */
export function DotField() {
  const ref = useRef<HTMLCanvasElement>(null);
  const allowed = useMotionAllowed();

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx || !allowed || !window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = canvas.height = Math.round(SIZE * dpr);
    canvas.style.width = canvas.style.height = `${SIZE}px`;
    let ink = "";
    let px = 0;
    let py = 0;
    let lastMove = 0;
    let raf = 0;
    const readInk = () => {
      ink = getComputedStyle(document.documentElement).getPropertyValue("--text").trim() || "#000";
    };

    const frame = (t: number) => {
      const intensity = Math.max(0, 1 - Math.max(0, t - lastMove) / DOT.linger);
      if (intensity <= 0) {
        canvas.style.visibility = "hidden";
        raf = 0;
        return;
      }
      // the square, centred on the pointer; dots sit on the page's lattice (tile centres), so
      // work in page coordinates and shift by the scroll
      const left = px - SIZE / 2;
      const top = py - SIZE / 2;
      canvas.style.transform = `translate3d(${left}px, ${top}px, 0)`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, SIZE, SIZE);
      ctx.fillStyle = ink;
      const g = DOT.gap;
      const ox = window.scrollX;
      const oy = window.scrollY;
      // first lattice column/row inside the square, in page coordinates
      const x0 = Math.ceil((left + ox - g / 2) / g) * g + g / 2;
      const y0 = Math.ceil((top + oy - g / 2) / g) * g + g / 2;
      for (let x = x0; x <= left + ox + SIZE; x += g) {
        for (let y = y0; y <= top + oy + SIZE; y += g) {
          const glow = dotGlow(Math.hypot(x - ox - px, y - oy - py), intensity);
          if (!glow) continue;
          ctx.globalAlpha = glow.alpha;
          ctx.beginPath();
          ctx.arc(x - ox - left, y - oy - top, glow.r, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
      raf = requestAnimationFrame(frame);
    };
    const wake = () => {
      if (raf) return;
      canvas.style.visibility = "visible";
      raf = requestAnimationFrame(frame);
    };
    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      px = e.clientX;
      py = e.clientY;
      lastMove = performance.now();
      wake();
    };

    readInk();
    // the theme can turn (sunset) while the page is open
    const themeWatch = new MutationObserver(readInk);
    themeWatch.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => {
      window.removeEventListener("pointermove", onMove);
      themeWatch.disconnect();
      cancelAnimationFrame(raf);
    };
  }, [allowed]);

  return <canvas ref={ref} aria-hidden data-dot-field className="pointer-events-none invisible fixed left-0 top-0 -z-10" />;
}
