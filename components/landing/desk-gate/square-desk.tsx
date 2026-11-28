"use client";

import { format } from "date-fns";
import { AnimatePresence, MotionConfig, motion, useMotionValue, useMotionValueEvent, useTransform, type MotionValue } from "motion/react";
import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { gsapEase } from "@/lib/motion";
import type { TimelineBuild } from "../shared/use-landing-timeline";
import { useStageScale } from "../shared/use-stage-scale";
import type { DeskData } from "./use-desk-data";

/**
 * The square desk (docs/v3/LANDING-DESK-GATE.md, scene 1). Seen straight down; nothing is tilted at
 * rest: every object sits at 0° on an 8 px grid, the notebook is centred, the pencil runs parallel
 * to the notebook's bottom edge, the books stand square to the right edge. Drawn at one size and
 * scaled as a whole.
 *
 * Engines: GSAP owns the intro (every `data-engine="gsap"` element); Motion owns the interactions,
 * always on an inner element, never on one GSAP animates.
 */
export type SquareLayout = {
  id: "desktop" | "phone";
  w: number;
  h: number;
  notebook: { x: number; y: number; w: number; h: number };
  sticky: { x: number; y: number; s: number };
  pencil: { x: number; y: number; w: number; travel: number };
  books?: { x: number; y: number; w: number };
  lamp?: { x: number; y: number };
  mug?: { x: number; y: number; r: number };
  pages: 1 | 2;
};

export const SQUARE_DESKTOP: SquareLayout = {
  id: "desktop",
  w: 1200,
  h: 640,
  notebook: { x: 296, y: 96, w: 608, h: 448 },
  sticky: { x: 112, y: 400, s: 144 },
  pencil: { x: 296, y: 576, w: 440, travel: 168 },
  books: { x: 944, y: 352, w: 224 },
  lamp: { x: 24, y: 32 },
  mug: { x: 1056, y: 152, r: 48 },
  pages: 2,
};

export const SQUARE_PHONE: SquareLayout = {
  id: "phone",
  w: 344,
  h: 560,
  notebook: { x: 0, y: 64, w: 344, h: 424 },
  sticky: { x: 232, y: 8, s: 104 },
  pencil: { x: 24, y: 512, w: 296, travel: 0 },
  pages: 1,
};

const ink = "var(--stone)";
const hair = { fill: "none", stroke: "currentColor", strokeWidth: 1, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, vectorEffect: "non-scaling-stroke" as const };
/** a path that starts undrawn; the intro (or the doodle) draws it by `strokeDashoffset` */
const undrawn = { pathLength: 1, strokeDasharray: 1, strokeDashoffset: 1 };

/* ------------------------------------------------------------------ art */

/** The lamp from straight above: a round weighted base with the switch, two straight arms, a round shade. */
function Lamp({ on, onToggle }: { on: boolean; onToggle: () => void }) {
  // geometry in the lamp's own 232 × 320 box; every joint is a true circle
  const base = { x: 48, y: 48 };
  const elbow = { x: 160, y: 80 };
  const shade = { x: 168, y: 216 };
  return (
    <div className="relative" style={{ width: 232, height: 320 }}>
      <svg data-lamp viewBox="0 0 232 320" width={232} height={320} className="absolute inset-0 text-stone" aria-hidden>
        <circle data-draw cx={base.x} cy={base.y} r={36} {...hair} fill="var(--surface-1)" {...undrawn} />
        <circle data-draw cx={base.x} cy={base.y} r={26} {...hair} strokeWidth={0.6} {...undrawn} />
        {/* the arms: two parallel straight lines each */}
        <path data-draw d={`M${base.x + 2} ${base.y - 6}L${elbow.x + 2} ${elbow.y - 6}M${base.x - 2} ${base.y + 6}L${elbow.x - 2} ${elbow.y + 6}`} {...hair} {...undrawn} />
        <path data-draw d={`M${elbow.x + 6} ${elbow.y}L${shade.x + 6} ${shade.y - 44}M${elbow.x - 6} ${elbow.y}L${shade.x - 6} ${shade.y - 44}`} {...hair} {...undrawn} />
        <circle data-draw cx={elbow.x} cy={elbow.y} r={8} {...hair} fill="var(--surface-1)" {...undrawn} />
        {/* the shade: outer rim, the bulb opening, twelve straight ribs */}
        <circle data-draw cx={shade.x} cy={shade.y} r={48} {...hair} fill="var(--surface-1)" {...undrawn} />
        <circle data-draw cx={shade.x} cy={shade.y} r={18} {...hair} {...undrawn} />
        <path
          data-draw
          d={Array.from({ length: 12 }, (_, i) => {
            const a = (i * Math.PI) / 6;
            const p = (r: number) => `${(shade.x + Math.cos(a) * r).toFixed(1)} ${(shade.y + Math.sin(a) * r).toFixed(1)}`;
            return `M${p(22)}L${p(44)}`;
          }).join("")}
          {...hair}
          strokeWidth={0.6}
          {...undrawn}
        />
      </svg>
      {/* the bulb glows when the lamp is on (CSS, inside the GSAP-owned layer) */}
      <span aria-hidden className="pointer-events-none absolute rounded-full transition-opacity duration-300" style={{ left: shade.x - 17, top: shade.y - 17, width: 34, height: 34, background: "var(--sunlight)", opacity: on ? 0.55 : 0 }} />
      {/* the switch is on the base */}
      <button
        type="button"
        aria-pressed={on}
        aria-label="Desk lamp"
        onClick={onToggle}
        data-desk-control="lamp"
        className="absolute grid place-items-center rounded-full outline-offset-4 focus-visible:outline-2 focus-visible:outline-accent"
        style={{ left: base.x - 22, top: base.y - 22, width: 44, height: 44 }}
      >
        <span aria-hidden className="relative block size-4 overflow-hidden rounded-full border border-stone" style={{ background: "var(--surface-2)" }}>
          <span className="absolute inset-0 transition-opacity duration-200" style={{ background: "var(--accent-terracotta)", opacity: on ? 1 : 0 }} />
        </span>
      </button>
    </div>
  );
}

/** Three books lying flat, stacked square: the top cover, and the spines of the two below. */
function Books({ w, names }: { w: number; names: string[] }) {
  const cover = 168;
  const spine = 28;
  const [a, b, c] = [names[0] ?? "Notes", names[1] ?? "Lectures", names[2] ?? "Problems"];
  return (
    <div className="relative" style={{ width: w, height: cover + spine * 2 }} aria-hidden>
      {/* a flat shadow, not a filter */}
      <span className="absolute rounded-[3px]" style={{ left: 6, top: 8, width: w, height: cover + spine * 2, background: "color-mix(in oklab, var(--text) 10%, transparent)" }} />
      {[
        { name: c, top: cover + spine, fill: "var(--surface-2)" },
        { name: b, top: cover, fill: "var(--surface-1)" },
      ].map((s) => (
        <div key={s.name + s.top} className="absolute left-0 flex items-center border border-stone px-3" style={{ top: s.top - 2, width: w, height: spine + 2, background: s.fill }}>
          <span className="truncate font-mono text-[10px] uppercase tracking-[0.14em] text-text-muted">{s.name}</span>
        </div>
      ))}
      <div className="absolute left-0 top-0 flex flex-col justify-between border border-stone p-4" style={{ width: w, height: cover, background: "var(--surface-2)" }}>
        <span className="block h-px w-full" style={{ background: ink, opacity: 0.4 }} />
        <span className="font-display text-xl leading-tight" style={{ fontWeight: 420 }}>
          {a}
        </span>
        <span className="block h-px w-16" style={{ background: ink, opacity: 0.4 }} />
      </div>
    </div>
  );
}

/** The mug from above: a full rim, the coffee, and a square handle. */
function Mug({ r }: { r: number }) {
  return (
    <svg viewBox={`0 0 ${r * 2 + 32} ${r * 2}`} width={r * 2 + 32} height={r * 2} className="text-stone" aria-hidden>
      <rect x={r * 2 - 4} y={r - 14} width={30} height={28} rx={8} {...hair} fill="var(--surface-1)" />
      <circle cx={r} cy={r} r={r - 1} {...hair} strokeWidth={1.4} fill="var(--surface-2)" />
      <circle cx={r} cy={r} r={r - 9} {...hair} strokeWidth={0.6} fill="color-mix(in oklab, var(--sunlight) 30%, var(--text) 45%)" />
    </svg>
  );
}

/** The pencil, rolled along by drag or the arrow keys. The facet lines move as it rolls. */
function Pencil({ w, x }: { w: number; x: MotionValue<number> }) {
  const roll = useTransform(x, (v) => (((v / 3) % 6) + 6) % 6);
  return (
    <svg viewBox={`0 0 ${w} 20`} width={w} height={20} className="block overflow-visible text-stone" aria-hidden>
      <rect x={3} y={6} width={w} height={16} rx={2} fill="color-mix(in oklab, var(--text) 10%, transparent)" />
      <path d={`M32 2H${w - 30}V18H32Z`} {...hair} fill="color-mix(in oklab, var(--urgency-near) 55%, var(--surface-1))" />
      <clipPath id="pencil-body">
        <rect x={32} y={2} width={w - 62} height={16} />
      </clipPath>
      <g clipPath="url(#pencil-body)">
        {/* three facet lines 6 apart; the group slides one facet as the pencil rolls one */}
        <motion.g style={{ y: roll }}>
          <path d={`M32 -4H${w - 30}M32 2H${w - 30}M32 8H${w - 30}M32 14H${w - 30}`} {...hair} strokeWidth={0.5} />
        </motion.g>
      </g>
      <path d="M2 10L32 2V18Z" {...hair} fill="var(--surface-2)" />
      <path d="M2 10L11 7.6V12.4Z" fill="currentColor" stroke="none" />
      <path d={`M${w - 30} 2H${w - 8}A6 6 0 0 1 ${w - 2} 8V12A6 6 0 0 1 ${w - 8} 18H${w - 30}Z`} {...hair} fill="var(--surface-2)" />
      <path d={`M${w - 36} 2V18`} {...hair} strokeWidth={0.6} />
    </svg>
  );
}

/** A straight ruled line under a heading: drawn left to right by the intro (a scaleX, compositor only). */
function Rule({ w }: { w: number }) {
  return (
    <span data-ink aria-hidden className="mt-2 block h-[1.2px] origin-left" style={{ width: w, background: ink }} />
  );
}

/* ------------------------------------------------------------------ the notebook's pages */

type Spread = "today" | "week";

function TodayPages({ data, now, layout }: { data: DeskData; now: number; layout: SquareLayout }) {
  const phone = layout.id === "phone";
  const { day } = data;
  const exam = data.exams[0];
  const left = (
    <div className={`relative flex h-full flex-col ${phone ? "gap-5 p-6 pl-8" : "gap-6 p-9 pl-12"}`}>
      <p className="type-label" data-line data-engine="gsap" data-dg-hide>
        {data.real ? "Today" : "A sample day"}
      </p>
      <div data-line data-engine="gsap" data-dg-hide>
        <p className="font-mono text-xs uppercase tracking-[0.14em] text-text-muted">{format(now, "EEEE")}</p>
        <p className={`font-display leading-none ${phone ? "mt-1 text-[40px]" : "mt-1.5 text-[46px]"}`} style={{ fontWeight: 420 }}>
          {format(now, "d MMMM")}
        </p>
        <Rule w={phone ? 200 : 224} />
      </div>
      <div data-line data-engine="gsap" data-dg-hide>
        <p className="type-label">Next class</p>
        <p className="mt-1 text-lg font-medium leading-snug">{day.next ? day.next.title : "Nothing more today"}</p>
        {day.next && <p className="tabular text-sm text-text-muted">{format(day.next.start, "HH:mm")}</p>}
      </div>
      <div data-line data-engine="gsap" data-dg-hide>
        <p className="type-label">Exam</p>
        <p className="mt-1 text-lg font-medium leading-snug">{exam ? exam.title : "None coming up"}</p>
        {exam && <p className="tabular text-sm text-text-muted">{exam.days === 0 ? "today" : exam.days === 1 ? "tomorrow" : `in ${exam.days} days`}</p>}
        <Rule w={144} />
      </div>
    </div>
  );
  const right = (
    <div className="relative flex h-full flex-col gap-4 p-9 pl-12">
      <p className="type-label" data-line data-engine="gsap" data-dg-hide>
        The day&apos;s classes
      </p>
      <ol className="flex flex-col gap-3.5">
        {day.classes.slice(0, 4).map((c) => (
          <li key={c.id} className="flex items-baseline gap-4 text-base" data-line data-engine="gsap" data-dg-hide>
            <span className="tabular w-12 shrink-0 text-sm text-text-muted">{format(c.start, "HH:mm")}</span>
            <span className="min-w-0 truncate">{c.title}</span>
          </li>
        ))}
        {day.classes.length === 0 && (
          <li className="text-base text-text-muted" data-line data-engine="gsap" data-dg-hide>
            No classes today.
          </li>
        )}
      </ol>
    </div>
  );
  return { left, right };
}

function WeekPages({ data, layout }: { data: DeskData; layout: SquareLayout }) {
  const phone = layout.id === "phone";
  const left = (
    <div className={`relative flex h-full flex-col ${phone ? "gap-4 p-6 pl-8" : "gap-5 p-9 pl-12"}`}>
      <p className="type-label">{data.real ? "This week" : "A sample week"}</p>
      <ol className="flex flex-col gap-3">
        {data.week.map((d) => (
          <li key={d.key} className="grid grid-cols-[3rem_1fr] items-baseline gap-2 text-sm leading-snug">
            <span className={`font-mono text-xs uppercase tracking-[0.14em] ${d.today ? "text-text" : "text-text-muted"}`}>
              {d.label}
              {d.today && <span className="sr-only"> (today)</span>}
            </span>
            <span className="line-clamp-2 min-w-0">{d.classes.length ? d.classes.map((c) => c.title).join(", ") : <span className="text-text-muted">Free</span>}</span>
          </li>
        ))}
      </ol>
    </div>
  );
  const right = (
    <div className="relative flex h-full flex-col gap-4 p-9 pl-12">
      <p className="type-label">Exams ahead</p>
      <ol className="flex flex-col gap-3.5">
        {data.exams.map((e) => (
          <li key={e.id} className="flex items-baseline justify-between gap-4 text-sm leading-snug">
            <span className="min-w-0">{e.title}</span>
            <span className="tabular shrink-0 text-sm text-text-muted">{e.days === 0 ? "today" : e.days === 1 ? "tomorrow" : `${e.days} days`}</span>
          </li>
        ))}
        {data.exams.length === 0 && <li className="text-base text-text-muted">None coming up.</li>}
      </ol>
    </div>
  );
  return { left, right };
}

/** The arch doodled in the margin after a while: a hint of where the semester begins. */
function Doodle({ phone }: { phone: boolean }) {
  // the top corner of the right page; on a phone the sticky note covers that corner, so the bottom one
  return (
    <svg data-doodle viewBox="0 0 56 60" width={56} height={60} className="pointer-events-none absolute text-stone" style={phone ? { right: 56, bottom: 16 } : { right: 32, top: 32 }} aria-hidden>
      <path data-doodle-line d="M8 58V28A20 20 0 0 1 48 28V58" {...hair} strokeWidth={1.1} {...undrawn} />
      <path data-doodle-line d="M18 58V30A10 10 0 0 1 38 30V58" {...hair} strokeWidth={0.8} {...undrawn} />
      <path data-doodle-line d="M2 58H54" {...hair} strokeWidth={1.1} {...undrawn} />
    </svg>
  );
}

function Notebook({ data, now, layout, reduced }: { data: DeskData; now: number; layout: SquareLayout; reduced: boolean }) {
  const [spread, setSpread] = useState<Spread>("today");
  const [leaf, setLeaf] = useState<null | { dir: 1 | -1; to: Spread }>(null);
  const pages = spread === "today" ? TodayPages({ data, now, layout }) : WeekPages({ data, layout });
  const two = layout.pages === 2;
  const next: Spread = spread === "today" ? "week" : "today";

  const turn = (to: Spread) => {
    if (leaf) {
      // a second turn while one is in the air: land on the new page at once
      setLeaf(null);
      setSpread(to);
      return;
    }
    if (to === spread) return;
    if (reduced) return setSpread(to);
    setLeaf({ dir: to === "week" ? 1 : -1, to });
  };

  // the leaf swaps the content as it passes the spine, and is gone when it lands
  const half = 0.28;
  useEffect(() => {
    if (!leaf) return;
    const t = window.setTimeout(() => setSpread(leaf.to), half * 1000);
    return () => window.clearTimeout(t);
  }, [leaf]);

  const onKey = (e: KeyboardEvent) => {
    const to = e.key === "ArrowRight" ? "week" : e.key === "ArrowLeft" ? "today" : null;
    if (!to) return;
    e.preventDefault();
    turn(to);
  };

  return (
    <motion.div
      className="surface-l3 relative size-full overflow-hidden rounded-[10px] border border-border-strong text-text"
      style={{ perspective: 1600 }}
      onPanEnd={(_, i) => {
        if (i.offset.x < -48) turn("week");
        else if (i.offset.x > 48) turn("today");
      }}
    >
      <div className="relative grid size-full" style={{ gridTemplateColumns: two ? "1fr 1fr" : "1fr" }} data-spread={spread}>
        {/* a straight margin line, as on a school notebook */}
        <span aria-hidden className="pointer-events-none absolute inset-y-0 w-px" style={{ left: layout.id === "phone" ? 20 : 32, background: "color-mix(in oklab, var(--accent-terracotta) 35%, transparent)" }} />
        {two && <span aria-hidden className="pointer-events-none absolute inset-y-0 w-px" style={{ left: "calc(50% + 32px)", background: "color-mix(in oklab, var(--accent-terracotta) 35%, transparent)" }} />}
        <div className="relative min-w-0">{pages.left}</div>
        {two && <div className="relative min-w-0">{pages.right}</div>}
        {/* the spine: a straight crease */}
        {two && <span aria-hidden className="pointer-events-none absolute inset-y-0 left-1/2 w-10 -translate-x-1/2" style={{ background: "linear-gradient(90deg, transparent, color-mix(in oklab, var(--text) 12%, transparent) 50%, transparent)" }} />}
        <Doodle phone={layout.id === "phone"} />
        {!data.real && (
          <p className="tabular pointer-events-none absolute bottom-4 text-[10px] uppercase tracking-[0.14em] text-text-faint" style={{ left: layout.id === "phone" ? 32 : "calc(50% + 48px)", right: layout.id === "phone" ? 120 : 48 }} data-line data-engine="gsap" data-dg-hide>
            Sample data. Nothing here is yours yet
          </p>
        )}
      </div>

      {/* the turning leaf: right page forward, left page back (one page on a phone) */}
      <AnimatePresence>
        {leaf && (
          <motion.span
            key={leaf.to}
            aria-hidden
            className="surface-l3 pointer-events-none absolute inset-y-0 border-border-strong"
            style={{
              left: two && leaf.dir === -1 ? 0 : two ? "50%" : 0,
              width: two ? "50%" : "100%",
              transformOrigin: leaf.dir === 1 ? "left center" : "right center",
              backfaceVisibility: "hidden",
              background: "linear-gradient(90deg, color-mix(in oklab, var(--text) 6%, var(--surface-2)), var(--surface-2))",
            }}
            initial={{ rotateY: 0 }}
            animate={{ rotateY: leaf.dir === 1 ? -180 : 180 }}
            transition={{ duration: half * 2, ease: [0.65, 0, 0.35, 1] }}
            onAnimationComplete={() => setLeaf(null)}
          />
        )}
      </AnimatePresence>

      {/* the page corner: click, drag the page, or ← / → */}
      <button
        type="button"
        data-desk-control="page"
        onClick={() => turn(next)}
        onKeyDown={onKey}
        aria-label={next === "week" ? "Turn the page to this week" : "Turn the page back to today"}
        className="group absolute bottom-0 right-0 size-11 outline-offset-[-4px] focus-visible:outline-2 focus-visible:outline-accent"
      >
        <span aria-hidden className="absolute bottom-0 right-0 block size-9 origin-bottom-right scale-[0.667] border-l border-t border-border-strong transition-transform duration-200 group-hover:scale-100" style={{ background: "linear-gradient(135deg, var(--surface-1) 50%, transparent 50%)" }} />
      </button>
    </motion.div>
  );
}

/* ------------------------------------------------------------------ the sticky note */

function Sticky({ s, now, deadline, real }: { s: number; now: number; deadline?: { title: string; at: number }; real: boolean }) {
  const [back, setBack] = useState(false);
  const when = deadline ? (format(deadline.at, "yyyy-MM-dd") === format(now, "yyyy-MM-dd") ? `today ${format(deadline.at, "HH:mm")}` : format(deadline.at, "EEE d MMM, HH:mm")) : "";
  return (
    <>
    <span className="sr-only" aria-live="polite">
      {back ? (deadline ? `Next deadline: ${deadline.title}, ${when}` : "Nothing due") : ""}
    </span>
    <button
      type="button"
      data-desk-control="sticky"
      aria-pressed={back}
      onClick={() => setBack((b) => !b)}
      className="group relative block size-full text-left outline-offset-4 focus-visible:outline-2 focus-visible:outline-accent"
      style={{ perspective: 800 }}
    >
      <span aria-hidden className="absolute inset-0 translate-x-1.5 translate-y-2" style={{ background: "color-mix(in oklab, var(--text) 10%, transparent)" }} />
      <motion.span className="absolute inset-0 block" style={{ transformStyle: "preserve-3d" }} animate={{ rotateY: back ? 180 : 0 }} transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}>
        <span className="absolute inset-0 flex flex-col justify-between p-3" style={{ backfaceVisibility: "hidden", background: "color-mix(in oklab, var(--urgency-near) 26%, var(--surface-1))", visibility: back ? "hidden" : "visible", transition: "visibility 0s linear 0.2s" }}>
          {/* the spaces between the lines are real text, so the note's name reads "Sat 28 Nov" */}
          <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-text-muted">{format(now, "EEE")}</span>{" "}
          <span className="font-display leading-none" style={{ fontWeight: 420, fontSize: s * 0.3 }}>
            {format(now, "d")}
          </span>{" "}
          <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-text-muted">{format(now, "MMM")}</span>
          <span className="sr-only">, sticky note: show the next deadline</span>
          {/* the corner lifts on hover */}
          <span aria-hidden className="absolute bottom-0 right-0 size-5 origin-bottom-right scale-0 transition-transform duration-200 group-hover:scale-100" style={{ background: "linear-gradient(135deg, color-mix(in oklab, var(--urgency-near) 40%, var(--surface-2)) 50%, var(--surface-0) 50%)" }} />
        </span>
        <span className="absolute inset-0 flex flex-col justify-between p-3" style={{ backfaceVisibility: "hidden", transform: "rotateY(180deg)", background: "color-mix(in oklab, var(--urgency-near) 18%, var(--surface-2))", visibility: back ? "visible" : "hidden", transition: "visibility 0s linear 0.2s" }}>
          <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-text-muted">{real ? "Next deadline" : "Sample deadline"}</span>{" "}
          <span className="text-sm font-medium leading-snug">{deadline ? deadline.title : "Nothing due"}</span>{" "}
          <span className="tabular text-xs text-text-muted">{when}</span>
          <span className="sr-only">, sticky note: show the date</span>
        </span>
      </motion.span>
    </button>
    </>
  );
}

/* ------------------------------------------------------------------ the scene */

function Layer({ name, amp, sx, sy, children }: { name: string; amp: number; sx: MotionValue<number>; sy: MotionValue<number>; children: ReactNode }) {
  const x = useTransform(sx, (v) => v * amp);
  const y = useTransform(sy, (v) => v * amp);
  return (
    <motion.div data-parallax={name} className="pointer-events-none absolute inset-0" style={{ x, y }}>
      {children}
    </motion.div>
  );
}

/** A plain absolute box at design coordinates. */
function At({ x, y, w, h, children, ...rest }: { x: number; y: number; w?: number; h?: number; children: ReactNode } & Record<`data-${string}`, string | boolean | undefined>) {
  return (
    // the layers let clicks through; only the things on the desk take them
    <div className="pointer-events-auto absolute" style={{ left: x, top: y, width: w, height: h }} {...rest}>
      {children}
    </div>
  );
}

export function SquareDesk({
  layout,
  data,
  now,
  parallax,
  reduced,
}: {
  layout: SquareLayout;
  data: DeskData | null;
  now: number;
  parallax: { sx: MotionValue<number>; sy: MotionValue<number> };
  reduced: boolean;
}) {
  const { ref, scale } = useStageScale(layout.w);
  const [lamp, setLamp] = useState(true);
  const pencilX = useMotionValue(0);
  const [pencilAt, setPencilAt] = useState(0);
  useMotionValueEvent(pencilX, "change", (v) => setPencilAt(Math.round(v / 24) * 24));
  const pencilKey = (e: KeyboardEvent) => {
    const step = e.key === "ArrowRight" ? 24 : e.key === "ArrowLeft" ? -24 : 0;
    if (!step) return;
    e.preventDefault();
    pencilX.set(Math.max(0, Math.min(layout.pencil.travel, pencilX.get() + step)));
  };
  const n = layout.notebook;
  const ready = !!(data && now);
  // drags happen inside a scaled stage: map pointer movement back into stage units
  const sc = useRef(scale);
  useEffect(() => {
    sc.current = scale;
  }, [scale]);

  return (
    <div ref={ref} className="relative w-full overflow-hidden rounded-panel" style={{ height: layout.h * scale }}>
      <MotionConfig transformPagePoint={(p) => ({ x: p.x / sc.current, y: p.y / sc.current })}>
        <div
          data-stage
          role="group"
          aria-label={`Your desk: an open notebook with ${data && !data.real ? "a sample day" : "today"}, a sticky note, a pencil${layout.lamp ? ", a lamp" : ""}${layout.books ? " and a stack of books" : ""}`}
          className="absolute left-0 top-0 overflow-hidden rounded-panel border border-border-strong text-stone"
          style={{ width: layout.w, height: layout.h, transform: `scale(${scale})`, transformOrigin: "top left", background: "var(--surface-0)" }}
        >
          {/* back: the lamp's light, the paper grain, the lamp, the mug */}
          <div data-layer="back" className="pointer-events-none absolute inset-0" style={{ opacity: 0.85 }}>
            <Layer name="back" amp={2} sx={parallax.sx} sy={parallax.sy}>
              <div data-light data-dg-hide data-engine="gsap" className="absolute inset-0">
                <div
                  className="absolute inset-0 transition-opacity duration-500"
                  style={{ opacity: lamp ? 1 : 0.15, background: `radial-gradient(ellipse 62% 78% at ${layout.lamp ? "16% 39%" : "50% 0%"}, color-mix(in oklab, var(--sunlight) 42%, transparent), transparent 70%)` }}
                />
              </div>
              {/* the paper grain: still (fading it in repainted the whole desk every frame) */}
              <div
                data-grain
                className="absolute inset-0 mix-blend-multiply"
                style={{ backgroundImage: "url(\"data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='160' height='160'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='2' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 .4  0 0 0 0 .32  0 0 0 0 .22  0 0 0 .5 0'/></filter><rect width='160' height='160' filter='url(%23n)'/></svg>\")", opacity: 0.5 }}
              />
              {layout.mug && (
                <At x={layout.mug.x - layout.mug.r} y={layout.mug.y - layout.mug.r} data-mug data-dg-hide data-engine="gsap">
                  <Mug r={layout.mug.r} />
                </At>
              )}
            </Layer>
          </div>

          {/* The layers below are also the keyboard's order, which follows the desk as it is read:
              the lamp, then the sticky note, the notebook and the pencil, left to right. */}
          {/* the lamp, on its own shallow layer (not dimmed with the back one) */}
          {layout.lamp && (
            <div className="pointer-events-none absolute inset-0">
              <Layer name="lamp" amp={2} sx={parallax.sx} sy={parallax.sy}>
                <At x={layout.lamp.x} y={layout.lamp.y} data-desk="lamp" data-dg-hide data-engine="gsap">
                  <Lamp on={lamp} onToggle={() => setLamp((v) => !v)} />
                </At>
              </Layer>
            </div>
          )}

          {/* middle: the books */}
          <div data-layer="mid" className="pointer-events-none absolute inset-0">
            <Layer name="mid" amp={4} sx={parallax.sx} sy={parallax.sy}>
              {layout.books && (
                <At x={layout.books.x} y={layout.books.y} w={layout.books.w} data-desk="books" data-dg-hide data-engine="gsap">
                  <Books w={layout.books.w} names={data?.subjects ?? []} />
                </At>
              )}
            </Layer>
          </div>

          {/* front: the sticky note, the notebook, the pencil */}
          <div className="pointer-events-none absolute inset-0">
            <Layer name="front" amp={6} sx={parallax.sx} sy={parallax.sy}>
              <At x={layout.sticky.x} y={layout.sticky.y} w={layout.sticky.s} h={layout.sticky.s} data-desk="sticky" data-dg-hide data-engine="gsap">
                {ready && <Sticky s={layout.sticky.s} now={now} deadline={data!.deadline} real={data!.real} />}
              </At>
              <At x={n.x} y={n.y} w={n.w} h={n.h} data-desk="notebook" data-dg-hide data-engine="gsap">
                {ready && <Notebook data={data!} now={now} layout={layout} reduced={reduced} />}
              </At>
              <At x={layout.pencil.x} y={layout.pencil.y} w={layout.pencil.w + layout.pencil.travel} data-desk="pencil" data-dg-hide data-engine="gsap">
                {layout.pencil.travel > 0 ? (
                  <motion.div
                    role="slider"
                    tabIndex={0}
                    aria-label="Pencil"
                    aria-valuemin={0}
                    aria-valuemax={layout.pencil.travel}
                    aria-valuenow={Math.min(layout.pencil.travel, pencilAt)}
                    aria-valuetext="Roll the pencil along the desk"
                    data-desk-control="pencil"
                    onKeyDown={pencilKey}
                    drag="x"
                    dragConstraints={{ left: 0, right: layout.pencil.travel }}
                    dragElastic={0.04}
                    dragMomentum
                    style={{ x: pencilX, width: layout.pencil.w, touchAction: "pan-y" }}
                    className="cursor-grab rounded-sm outline-offset-4 focus-visible:outline-2 focus-visible:outline-accent active:cursor-grabbing"
                  >
                    <Pencil w={layout.pencil.w} x={pencilX} />
                  </motion.div>
                ) : (
                  <Pencil w={layout.pencil.w} x={pencilX} />
                )}
              </At>
            </Layer>
          </div>
        </div>
      </MotionConfig>
    </div>
  );
}

/**
 * The square desk's intro, seconds from first paint (LANDING-DESK-GATE.md, scene 1):
 *
 *   0 – 0.8    the lamp light rises, paper grain fades in; the lamp is drawn (desktop)
 *   0.4 – 1.8  the objects slide in and settle square: books from the right, the notebook from
 *              below, the pencil from the right, the sticky note drops. Any rotation ends at 0°
 *   1.8 – 2.6  depth: the back layer settles to 0.85 (opacity only: no blur, no filters)
 *   2.6 – 3.8  the page writes itself: ruled lines drawn left to right, the lines appear in turn
 *
 * `fromTo` throughout, so end states do not depend on the stylesheet. Returns the end time.
 */
export function squareDeskIn({ tl, phone }: Pick<TimelineBuild, "tl" | "phone">, layout: SquareLayout, at = 0): number {
  tl.fromTo("[data-light]", { opacity: 0 }, { opacity: 1, duration: 0.8, ease: "none" }, at);
  if (layout.lamp) tl.fromTo("[data-desk='lamp']", { opacity: 0 }, { opacity: 1, duration: 0.3, ease: "none" }, at + 0.2);
  if (!phone && layout.lamp) tl.fromTo("[data-lamp] [data-draw]", { strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: 1.1, stagger: 0.06, ease: gsapEase.out }, at + 0.2);
  if (layout.mug) tl.fromTo("[data-mug]", { opacity: 0 }, { opacity: 1, duration: 0.8, ease: "none" }, at + 0.4);

  if (layout.books) tl.fromTo("[data-desk='books']", { x: 56, rotation: 3, opacity: 0 }, { x: 0, rotation: 0, opacity: 1, duration: 0.9, ease: gsapEase.out }, at + 0.4);
  tl.fromTo("[data-desk='notebook']", { y: 64, rotation: -2, opacity: 0 }, { y: 0, rotation: 0, opacity: 1, duration: 1.0, ease: gsapEase.out }, at + 0.6);
  tl.fromTo("[data-desk='pencil']", { x: 120, opacity: 0 }, { x: 0, opacity: 1, duration: 1.0, ease: gsapEase.out }, at + 0.8);
  tl.fromTo("[data-desk='sticky']", { y: -16, rotation: -3, opacity: 0 }, { y: 0, rotation: 0, opacity: 1, duration: 0.6, ease: gsapEase.out }, at + 1.2);


  tl.fromTo("[data-ink]", { scaleX: 0 }, { scaleX: 1, duration: 0.6, stagger: 0.45, ease: gsapEase.inOut }, at + 2.6);
  tl.fromTo("[data-line]", { opacity: 0, y: 6 }, { opacity: 1, y: 0, duration: 0.45, stagger: 0.14, ease: gsapEase.out }, at + 2.6);
  return at + 3.8;
}
