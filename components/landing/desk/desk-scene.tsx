"use client";

import { format } from "date-fns";
import { DrawSVGPlugin } from "gsap/DrawSVGPlugin";
import { motion, useMotionValue, useSpring, useTransform, type MotionValue } from "motion/react";
import { useEffect, type ReactNode, type RefObject } from "react";
import { BookStack } from "@/components/art/book-stack";
import { DeskLamp } from "@/components/art/desk-lamp";
import { gsapEase } from "@/lib/motion";
import { registerGsapPlugins, type TimelineBuild } from "../shared/use-landing-timeline";
import { useStageScale } from "../shared/use-stage-scale";
import type { DeskDay } from "./use-desk-day";

registerGsapPlugins(DrawSVGPlugin);

/** The desk is drawn at one size and scaled as a whole, like the Blueprint's sheet. */
export type Layout = {
  id: "desktop" | "phone";
  w: number;
  h: number;
  notebook: { x: number; y: number; w: number; h: number; r: number };
  sticky: { x: number; y: number; s: number; r: number };
  books?: { x: number; y: number; w: number; h: number };
  pencil: { x: number; y: number; w: number; r: number };
  lamp?: { x: number; y: number; w: number };
  mug?: { x: number; y: number; r: number };
  /** two facing pages, or one */
  pages: 1 | 2;
};

export const DESKTOP: Layout = {
  id: "desktop",
  w: 1200,
  h: 640,
  notebook: { x: 290, y: 96, w: 600, h: 448, r: -1.5 },
  sticky: { x: 116, y: 392, s: 148, r: -2 },
  books: { x: 940, y: 344, w: 240, h: 185 },
  pencil: { x: 300, y: 580, w: 440, r: 3 },
  lamp: { x: 20, y: -16, w: 220 },
  mug: { x: 1010, y: 150, r: 54 },
  pages: 2,
};

/** A top-down crop: the notebook fills the width, the books and pencil are edge details. */
export const PHONE: Layout = {
  id: "phone",
  w: 348,
  h: 560,
  notebook: { x: 0, y: 64, w: 348, h: 424, r: -1 },
  sticky: { x: 232, y: 0, s: 108, r: -2 },
  books: { x: 214, y: 470, w: 190, h: 146 },
  pencil: { x: 24, y: 520, w: 280, r: 2 },
  pages: 1,
};

/** The page's own text, for the notebook: today's date, the next class, an exam line. */
function Page({ day, now, layout }: { day: DeskDay | null; now: number; layout: Layout }) {
  const phone = layout.id === "phone";
  const next = day?.next;
  const exam = day?.exam;
  const examDays = exam && now ? Math.max(0, Math.round((new Date(exam.at).setHours(0, 0, 0, 0) - new Date(now).setHours(0, 0, 0, 0)) / 86_400_000)) : 0;
  const left = (
    <div className={`relative flex h-full flex-col ${phone ? "gap-5 p-6" : "gap-6 p-9"}`}>
      <p className="type-label" data-line data-engine="gsap" data-desk-hide>
        {day?.real ? "Today" : "A sample day"}
      </p>
      <div data-line data-engine="gsap" data-desk-hide>
        <p className="font-mono text-xs uppercase tracking-[0.14em] text-text-muted">{now ? format(now, "EEEE") : ""}</p>
        <p className={`font-display leading-none ${phone ? "mt-1 text-[40px]" : "mt-1.5 text-[46px]"}`} style={{ fontWeight: 420 }}>
          {now ? format(now, "d MMMM") : ""}
        </p>
        <svg viewBox="0 0 240 10" className="mt-2 w-56 text-stone" fill="none" stroke="currentColor" strokeWidth={1.3} strokeLinecap="round" aria-hidden>
          <path data-ink d="M2 6C30 2 52 9 84 5S150 3 180 6s40 1 58-2" />
        </svg>
      </div>
      <div data-line data-engine="gsap" data-desk-hide>
        <p className="type-label">Next class</p>
        <p className="mt-1 text-lg font-medium leading-snug">{next ? next.title : "Nothing more today"}</p>
        {next && <p className="tabular text-sm text-text-muted">{format(next.start, "HH:mm")}</p>}
      </div>
      <div data-line data-engine="gsap" data-desk-hide>
        <p className="type-label">Exam</p>
        <p className="mt-1 text-lg font-medium leading-snug">{exam ? exam.title : "None coming up"}</p>
        {exam && (
          <p className="tabular text-sm text-text-muted">
            {examDays === 0 ? "today" : examDays === 1 ? "tomorrow" : `in ${examDays} days`}
          </p>
        )}
        <svg viewBox="0 0 160 8" className="mt-2 w-36 text-stone" fill="none" stroke="currentColor" strokeWidth={1.3} strokeLinecap="round" aria-hidden>
          <path data-ink d="M2 5C28 2 54 7 84 4s46 2 74 0" />
        </svg>
      </div>
    </div>
  );
  const right = (
    <div className="relative flex h-full flex-col gap-4 p-9">
      <p className="type-label" data-line data-engine="gsap" data-desk-hide>
        The day&apos;s classes
      </p>
      <ol className="flex flex-col gap-3.5">
        {(day?.classes ?? []).slice(0, 4).map((c) => (
          <li key={c.id} className="flex items-baseline gap-4 text-base" data-line data-engine="gsap" data-desk-hide>
            <span className="tabular w-12 shrink-0 text-sm text-text-muted">{format(c.start, "HH:mm")}</span>
            <span className="min-w-0 truncate">{c.title}</span>
          </li>
        ))}
        {day && day.classes.length === 0 && (
          <li className="text-base text-text-muted" data-line data-engine="gsap" data-desk-hide>
            No classes today.
          </li>
        )}
      </ol>
      {day && !day.real && (
        <p className="tabular mt-auto text-[11px] uppercase tracking-[0.14em] text-text-faint" data-line data-engine="gsap" data-desk-hide>
          Sample data. Nothing here is yours yet
        </p>
      )}
    </div>
  );
  return (
    <div className="relative grid size-full" style={{ gridTemplateColumns: layout.pages === 2 ? "1fr 1fr" : "1fr" }}>
      {/* a margin line, as on a school notebook */}
      <span aria-hidden className="pointer-events-none absolute inset-y-0 w-px" style={{ left: phone ? 18 : 28, background: "color-mix(in oklab, var(--accent-terracotta) 35%, transparent)" }} />
      {left}
      {layout.pages === 2 && right}
      {layout.pages === 2 && <span aria-hidden className="pointer-events-none absolute inset-y-0 left-1/2 w-12 -translate-x-1/2" style={{ background: "linear-gradient(90deg, transparent, color-mix(in oklab, var(--text) 14%, transparent) 50%, transparent)" }} />}
      {phone && day && !day.real && (
        <p className="tabular absolute inset-x-6 bottom-4 text-[10px] uppercase tracking-[0.14em] text-text-faint" data-line data-engine="gsap" data-desk-hide>
          Sample data. Nothing here is yours yet
        </p>
      )}
    </div>
  );
}

/** A depth layer that follows the pointer a few px (springs, desktop only). */
function Layer({ name, amp, sx, sy, className = "", children }: { name: string; amp: number; sx: MotionValue<number>; sy: MotionValue<number>; className?: string; children: ReactNode }) {
  const x = useTransform(sx, (v) => v * amp);
  const y = useTransform(sy, (v) => v * amp);
  return (
    <motion.div data-parallax={name} className={`absolute inset-0 ${className}`} style={{ x, y }}>
      {children}
    </motion.div>
  );
}

/** Pointer position over `area` as springs in -1…1; zero (and still) when parallax is off. */
export function useParallax(area: RefObject<HTMLElement | null>, enabled: boolean) {
  const px = useMotionValue(0);
  const py = useMotionValue(0);
  const sx = useSpring(px, { stiffness: 90, damping: 18 });
  const sy = useSpring(py, { stiffness: 90, damping: 18 });
  useEffect(() => {
    const el = area.current;
    if (!enabled || !el) {
      px.set(0);
      py.set(0);
      return;
    }
    const move = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      px.set(Math.max(-1, Math.min(1, ((e.clientX - r.left) / r.width) * 2 - 1)));
      py.set(Math.max(-1, Math.min(1, ((e.clientY - r.top) / r.height) * 2 - 1)));
    };
    const leave = () => {
      px.set(0);
      py.set(0);
    };
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerleave", leave);
    return () => {
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerleave", leave);
    };
  }, [area, enabled, px, py]);
  return { sx, sy };
}

/**
 * The Desk's part of the intro (docs/v3/ARCHITECTURE.md §5.4), seconds from first paint:
 *
 *   0 – 0.8    the lamp light rises, paper grain fades in; the lamp is drawn
 *   0.4 – 1.8  materials slide in from off the desk: books from the right, the notebook from
 *              below, the pencil rolls in, the sticky note drops
 *   1.8 – 2.6  focus pull: the back and middle layers blur to 2 px while the notebook stays sharp
 *   2.6 – 3.8  the page writes itself: ink underlines are drawn, the lines appear in turn
 *   3.8        the caller adds "Open today"
 *
 * `fromTo` throughout, so end states do not depend on the stylesheet. Returns the end time.
 */
export function deskIn({ tl, phone }: Pick<TimelineBuild, "tl" | "phone">, layout: Layout, at = 0): number {
  tl.fromTo("[data-light]", { opacity: 0 }, { opacity: 1, duration: 0.8, ease: "none" }, at);
  tl.fromTo("[data-grain]", { opacity: 0 }, { opacity: 0.5, duration: 0.8, ease: "none" }, at);
  if (!phone) tl.fromTo("[data-lamp] [data-draw]", { strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: 1.2, stagger: 0.06, ease: gsapEase.out }, at + 0.2);
  if (layout.mug) tl.fromTo("[data-mug]", { opacity: 0 }, { opacity: 1, duration: 0.8, ease: "none" }, at + 0.4);

  const n = layout.notebook;
  tl.fromTo("[data-desk='books']", { x: 60, rotation: 4, opacity: 0 }, { x: 0, rotation: 1.5, opacity: 1, duration: 0.9, ease: gsapEase.out }, at + 0.4);
  tl.fromTo("[data-desk='notebook']", { y: 80, rotation: n.r - 2.5, opacity: 0 }, { y: 0, rotation: n.r, opacity: 1, duration: 1.0, ease: gsapEase.out }, at + 0.6);
  tl.fromTo("[data-desk='pencil']", { x: 140, rotation: layout.pencil.r + 22, opacity: 0 }, { x: 0, rotation: layout.pencil.r, opacity: 1, duration: 1.1, ease: gsapEase.out }, at + 0.8);
  tl.fromTo("[data-desk='sticky']", { y: -20, rotation: layout.sticky.r - 4, opacity: 0 }, { y: 0, rotation: layout.sticky.r, opacity: 1, duration: 0.6, ease: gsapEase.out }, at + 1.2);

  // focus pull: a filter on one layer at a time (these two are siblings, not nested)
  tl.fromTo("[data-layer='back']", { filter: "blur(0px)" }, { filter: "blur(2px)", duration: 0.8, ease: "none" }, at + 1.8);
  tl.fromTo("[data-layer='mid']", { filter: "blur(0px)" }, { filter: "blur(2px)", duration: 0.8, ease: "none" }, at + 1.8);

  // the page writes itself
  tl.fromTo("[data-ink]", { drawSVG: "0%" }, { drawSVG: "100%", duration: 0.7, stagger: 0.5, ease: gsapEase.inOut }, at + 2.6);
  tl.fromTo("[data-line]", { opacity: 0, y: 6 }, { opacity: 1, y: 0, duration: 0.45, stagger: 0.16, ease: gsapEase.out }, at + 2.6);
  return at + 3.8;
}

/**
 * The scene: a desk seen from above, warm lamplight from the top left, an open notebook that is
 * today on paper, a stack of books, a pencil, a sticky note with the real date and a mug ring. It
 * is one image to assistive technology; the page's text is also in the page, so the call to
 * action is the only control in it. Three depth layers follow the pointer (desktop, full motion).
 */
export function DeskScene({
  layout,
  day,
  now,
  parallax,
  opening,
  pageLayoutId,
}: {
  layout: Layout;
  day: DeskDay | null;
  now: number;
  parallax: { sx: MotionValue<number>; sy: MotionValue<number> };
  opening: boolean;
  pageLayoutId: string;
}) {
  const { ref, scale } = useStageScale(layout.w);
  const n = layout.notebook;

  return (
    <div ref={ref} className="relative w-full overflow-hidden rounded-panel" style={{ height: layout.h * scale }}>
      <div
        data-stage
        role="img"
        aria-label={`A desk seen from above: an open notebook with today's date, the next class and an exam, a stack of books, a pencil and a sticky note${day && !day.real ? ". The page shows a sample day" : ""}`}
        className="absolute left-0 top-0 overflow-hidden rounded-panel border border-border-strong text-stone"
        style={{ width: layout.w, height: layout.h, transform: `scale(${scale})`, transformOrigin: "top left", background: "var(--surface-0)" }}
      >
        {/* back layer: the desk's light and grain, the lamp, a mug ring */}
        <div data-layer="back" data-engine="gsap" className="absolute inset-0">
          <Layer name="back" amp={4} sx={parallax.sx} sy={parallax.sy}>
            <div data-light data-desk-hide data-engine="gsap" className="absolute inset-0" style={{ background: "radial-gradient(ellipse 70% 80% at 12% 0%, color-mix(in oklab, var(--sunlight) 42%, transparent), transparent 70%)" }} />
            <div
              data-grain
              data-desk-hide
              data-engine="gsap"
              className="absolute inset-0 mix-blend-multiply"
              style={{ backgroundImage: "url(\"data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='160' height='160'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='2' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 .4  0 0 0 0 .32  0 0 0 0 .22  0 0 0 .5 0'/></filter><rect width='160' height='160' filter='url(%23n)'/></svg>\")", opacity: 0.5 }}
            />
            {layout.lamp && (
              <div data-lamp className="absolute" style={{ left: layout.lamp.x, top: layout.lamp.y, width: layout.lamp.w }}>
                <DeskLamp draw className="w-full" />
              </div>
            )}
            {layout.mug && (
              <svg data-mug data-desk-hide data-engine="gsap" className="absolute text-stone-faint" style={{ left: layout.mug.x - layout.mug.r, top: layout.mug.y - layout.mug.r }} width={layout.mug.r * 2} height={layout.mug.r * 2} viewBox="0 0 100 100" fill="none" stroke="currentColor" strokeLinecap="round" aria-hidden>
                <circle cx={50} cy={50} r={44} strokeWidth={3} strokeDasharray="210 70" />
                <circle cx={50} cy={50} r={40} strokeWidth={1} strokeDasharray="120 150" />
              </svg>
            )}
          </Layer>
        </div>

        {/* middle layer: books and pencil */}
        <div data-layer="mid" data-engine="gsap" className="absolute inset-0">
          <Layer name="mid" amp={8} sx={parallax.sx} sy={parallax.sy}>
            {layout.books && (
              <div data-desk="books" data-desk-hide data-engine="gsap" className="absolute" style={{ left: layout.books.x, top: layout.books.y, width: layout.books.w }}>
                <BookStack className="w-full drop-shadow-[2px_6px_8px_rgb(0_0_0/0.18)]" />
              </div>
            )}
            <div data-desk="pencil" data-desk-hide data-engine="gsap" className="absolute" style={{ left: layout.pencil.x, top: layout.pencil.y, width: layout.pencil.w, transformOrigin: "left center" }}>
              <svg viewBox="0 0 440 18" className="w-full drop-shadow-[1px_3px_3px_rgb(0_0_0/0.2)]" fill="none" stroke="currentColor" strokeWidth={1} strokeLinejoin="round" aria-hidden>
                <path d="M30 2h380v14H30z" fill="color-mix(in oklab, var(--urgency-near) 55%, var(--surface-1))" />
                <path d="M2 9L30 2v14z" fill="var(--surface-2)" />
                <path d="M2 9L10 6.5v5z" fill="currentColor" />
                <path d="M410 2h22a6 6 0 0 1 6 6v2a6 6 0 0 1-6 6h-22z" fill="var(--surface-2)" />
                <path d="M404 2v14M30 8h374M30 11h374" strokeWidth={0.5} />
              </svg>
            </div>
          </Layer>
        </div>

        {/* front layer: the notebook, and the sticky note on it (not blurred) */}
        <div className="absolute inset-0">
          <Layer name="front" amp={12} sx={parallax.sx} sy={parallax.sy}>
            <div data-desk="notebook" data-desk-hide data-engine="gsap" className="absolute" style={{ left: n.x, top: n.y, width: n.w, height: n.h, transformOrigin: "center" }}>
              {!opening && (
                <motion.div layoutId={pageLayoutId} className="surface-l3 relative size-full overflow-hidden rounded-[10px] border border-border-strong text-text" style={{ borderRadius: 10 }}>
                  <Page day={day} now={now} layout={layout} />
                </motion.div>
              )}
            </div>
            <div
              data-desk="sticky"
              data-desk-hide
              data-engine="gsap"
              className="absolute flex flex-col justify-between p-3 text-text shadow-elev-2"
              style={{ left: layout.sticky.x, top: layout.sticky.y, width: layout.sticky.s, height: layout.sticky.s, background: "color-mix(in oklab, var(--urgency-near) 26%, var(--surface-1))" }}
            >
              <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-text-muted">{now ? format(now, "EEE") : ""}</span>
              <span className="font-display text-[44px] leading-none" style={{ fontWeight: 420 }}>
                {now ? format(now, "d") : ""}
              </span>
              <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-text-muted">{now ? format(now, "MMM") : ""}</span>
            </div>
          </Layer>
        </div>
      </div>
    </div>
  );
}
