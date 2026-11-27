"use client";

import { motion, useMotionValue, useTransform, type MotionValue } from "motion/react";
import { useRef } from "react";
import { useNow } from "@/lib/clock";
import { useMediaQuery } from "@/lib/use-media-query";
import { useMotionAllowed } from "@/lib/use-motion-allowed";
import { DEMO_SUBJECTS, DEMO_WEEK, WEEK_FROM, WEEK_TO, type WeekBlock } from "@/lib/welcome/demo";
import { useSectionProgress } from "./page-scroll";
import { Eyebrow } from "./parts";

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri"];
const SPAN = WEEK_TO - WEEK_FROM;
const pct = (h: number) => `${((h - WEEK_FROM) / SPAN) * 100}%`;
const width = (b: WeekBlock) => `calc(${((b.end - b.start) / SPAN) * 100}% - 2px)`;

/** Where block `i` starts, scattered: deterministic, so every visit (and the server) agree. */
function scatter(i: number) {
  const a = Math.sin(i * 12.9898 + 4.1) * 43758.5453;
  const b = Math.sin(i * 78.233 + 1.7) * 12543.1234;
  const fx = (a - Math.floor(a)) * 2 - 1; // -1…1
  const fy = (b - Math.floor(b)) * 2 - 1;
  // mostly over and to the right of the board, so the flying blocks don't cover the copy
  return { x: fx * 170 + 60, y: fy * 150, r: fx * fy * 22 };
}

/**
 * "Your week." Sticky: the class blocks start scattered over the board and settle into the
 * week as you scroll through (transform and opacity only, driven by scroll, never by time).
 * Reduced motion: the finished week, no sticky stage.
 */
export function WeekSection() {
  const allowed = useMotionAllowed();
  const stage = useRef<HTMLElement>(null);
  const scrollYProgress = useSectionProgress(stage);
  const wide = useMediaQuery("(min-width: 768px)");

  const copy = (
    <div className="flex max-w-md flex-col gap-4">
      <Eyebrow>01 · Timetable</Eyebrow>
      <h2 id="week-title" className="font-display text-[clamp(2.4rem,5vw,3.75rem)] leading-[1.02] tracking-[-0.02em]" style={{ fontWeight: 420 }}>
        Your week.
      </h2>
      <p className="text-lg text-text-muted">
        Draw your timetable once. Every class lands on the clock, A and B weeks and holidays included, and the next one is always in view.
      </p>
    </div>
  );

  if (!allowed) {
    return (
      <section id="week" aria-labelledby="week-title" className="mx-auto grid w-full max-w-[1180px] items-center gap-10 px-5 py-24 sm:px-8 md:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]">
        {copy}
        <Board />
      </section>
    );
  }
  return (
    <section id="week" ref={stage} aria-labelledby="week-title" className="relative h-[240vh]">
      <div className="sticky top-0 flex min-h-dvh items-center overflow-x-clip">
        <div className="mx-auto grid w-full max-w-[1180px] items-center gap-10 px-5 py-16 sm:px-8 md:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]">
          {copy}
          <Board progress={scrollYProgress} spread={wide ? 1 : 0.45} />
        </div>
      </div>
    </section>
  );
}

/** The week as the app draws it: five ruled days, 08–18, a block per class. */
function Board({ progress, spread = 1 }: { progress?: MotionValue<number>; spread?: number }) {
  const now = useNow(); // 0 while prerendering, so the server and the first render agree
  const today = now ? new Date(now).getDay() : -1; // 1 = Mon … 5 = Fri
  // static (reduced motion): a progress that is already at the end, so every block is home
  const still = useMotionValue(1);
  const p = progress ?? still;
  return (
    <figure aria-label="A sample week of classes" className="rounded-panel border border-border bg-surface-1 p-4 shadow-elev-2 sm:p-6">
      <div className="mb-3 flex items-center justify-between">
        <Eyebrow>Sample week</Eyebrow>
      </div>
      <div className="grid grid-cols-[2.5rem_minmax(0,1fr)] gap-y-2">
        <span />
        <div className="relative h-5" aria-hidden>
          {[8, 10, 12, 14, 16, 18].map((h) => (
            <span key={h} className="absolute -translate-x-1/2 font-mono text-[10px] text-text-faint" style={{ left: pct(h) }}>
              {String(h).padStart(2, "0")}
            </span>
          ))}
        </div>
        {DAYS.map((d, day) => (
          <Row key={d} label={d} day={day} isToday={today === day + 1} progress={p} spread={spread} />
        ))}
      </div>
      {/* phones label blocks with two-letter codes: here is what they stand for */}
      <ul className="mt-4 flex flex-wrap gap-x-4 gap-y-1.5 text-[11px] text-text-muted sm:hidden" aria-label="Subjects">
        {DEMO_SUBJECTS.map((s) => (
          <li key={s.id} className="flex items-center gap-1.5">
            <span aria-hidden className="size-2 rounded-pill" style={{ background: s.color }} />
            <span className="font-mono font-medium text-text">{s.code}</span>
            {s.name}
          </li>
        ))}
      </ul>
    </figure>
  );
}

function Row({ label, day, isToday, progress, spread }: { label: string; day: number; isToday: boolean; progress: MotionValue<number>; spread: number }) {
  return (
    <>
      <span className={`self-center font-mono text-[11px] uppercase tracking-[0.12em] ${isToday ? "text-text" : "text-text-faint"}`}>{label}</span>
      <div className="relative h-11 rounded-chip border border-border bg-bg/60 sm:h-12">
        {[10, 12, 14, 16].map((h) => (
          <span key={h} aria-hidden className="absolute inset-y-1 w-px bg-border" style={{ left: pct(h) }} />
        ))}
        {DEMO_WEEK.filter((b) => b.day === day).map((b) => (
          <Block key={b.id} b={b} index={DEMO_WEEK.indexOf(b)} progress={progress} spread={spread} />
        ))}
      </div>
    </>
  );
}

const round = (n: number, to: number) => Math.round(n * to) / to;

function Block({ b, index, progress, spread }: { b: WeekBlock; index: number; progress: MotionValue<number>; spread: number }) {
  const s = scatter(index);
  // each block settles in its own window of the scroll, a little after the one before
  const from = 0.06 + index * 0.025;
  const to = from + 0.42;
  const k = useTransform(progress, [from, to], [1, 0], { ease: (t) => 1 - (1 - t) ** 3 });
  // Rounded: Motion writes the server's styles with 4 decimals and the client's with full
  // precision, and the difference alone is a hydration mismatch. Whole tenths are the same string
  // both ways (and invisible: a tenth of a pixel, a tenth of a degree, a hundredth of opacity).
  const x = useTransform(k, (v) => round(v * s.x * spread, 10));
  const y = useTransform(k, (v) => round(v * s.y * spread, 10));
  const rotate = useTransform(k, (v) => round(v * s.r, 10));
  const opacity = useTransform(k, (v) => round(1 - v * 0.35, 100));
  const time = (h: number) => `${String(Math.floor(h)).padStart(2, "0")}:${h % 1 ? "30" : "00"}`;
  return (
    <motion.div
      className="absolute inset-y-1 flex min-w-0 items-center overflow-hidden rounded-[5px] border-l-[3px] px-1.5 sm:px-2"
      style={{
        left: pct(b.start),
        width: width(b),
        borderColor: b.subject.color,
        background: `color-mix(in oklab, ${b.subject.color} 16%, var(--surface-1))`,
        x,
        y,
        rotate,
        opacity,
      }}
      title={`${b.subject.name}, ${time(b.start)}–${time(b.end)}`}
    >
      <span className="truncate text-[11px] font-medium leading-tight sm:text-xs">
        <span className="sm:hidden">{b.subject.code}</span>
        <span className="hidden sm:inline">{b.subject.short}</span>
      </span>
    </motion.div>
  );
}
