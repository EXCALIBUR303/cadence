"use client";

import { motion, useMotionValueEvent, useTransform, type MotionValue } from "motion/react";
import { useCallback, useEffect, useMemo, useRef } from "react";
import { useNow } from "@/lib/clock";
import { usePrefs } from "@/lib/prefs";
import { formatClock } from "@/lib/schedule/format";
import { skyCore } from "@/lib/theme/sky-core";
import { angleOf, arc, point } from "@/lib/today/instrument-geometry";
import { useMotionAllowed } from "@/lib/use-motion-allowed";
import { PHASE_LABEL, skyScrub, stopAt, type SkyScrub, type SkyStop } from "@/lib/welcome/sky-scrub";
import { useSectionProgress } from "./page-scroll";
import { Eyebrow } from "./parts";

const HOUR = 3_600_000;
const R = 168;
const TICKS = Array.from({ length: 24 }, (_, h) => {
  const a = 180 + h * 15;
  const [x0, y0] = point(a, R - 16);
  const [x1, y1] = point(a, R - (h % 6 === 0 ? 30 : 22));
  return `M${x0.toFixed(1)} ${y0.toFixed(1)}L${x1.toFixed(1)} ${y1.toFixed(1)}`;
}).join("");

/** Paint one moment of the sky onto `el` (a subtree theme: data-theme plus the sun's variables). */
function paint(el: HTMLElement, s: SkyStop) {
  el.dataset.theme = s.dark ? "dark" : "light";
  el.dataset.body = s.dark ? "moon" : "sun";
  for (const [k, v] of Object.entries(s.vars)) el.style.setProperty(k, v);
}

/**
 * "Your sky." The last and biggest moment: a sticky panel whose palette is scrubbed through the
 * visitor's day as they scroll, from before dawn to night, with the sun (then the moon) moving
 * round the dial. The colours are the Auto theme's own, from `skyCore` for each 5-minute step.
 * Scroll-driven, never timed. Writes go straight to the panel (no React render per frame).
 * Reduced motion: four still panels, dawn to night.
 */
export function SkySection() {
  const allowed = useMotionAllowed();
  const now = useNow();
  const loc = usePrefs((s) => s.location);
  const dayStart = now ? new Date(new Date(now).toDateString()).getTime() : 0;
  const lat = loc?.lat ?? null;
  const lon = loc?.lon ?? null;
  const scrub = useMemo(() => (dayStart ? skyScrub(dayStart + 12 * HOUR, lat, lon) : null), [dayStart, lat, lon]);
  const times = useMemo(() => (dayStart ? skyCore(dayStart + 12 * HOUR, lat, lon).times : null), [dayStart, lat, lon]);

  const copy = (
    <div className="flex max-w-md flex-col gap-4">
      <Eyebrow>04 · Light and dark</Eyebrow>
      <h2 id="sky-title" className="font-display text-[clamp(2.4rem,5vw,3.75rem)] leading-[1.02] tracking-[-0.02em]" style={{ fontWeight: 420 }}>
        Your sky.
      </h2>
      <p className="text-lg text-text-muted">
        Cadence follows your sun: parchment by day, lamplight by night, turning at your sunrise and sunset.
        {allowed ? " Scroll, and watch your day go by." : ""}
      </p>
      <p className="text-sm text-text-faint">Times are estimated from your time zone until you share a location in Settings.</p>
    </div>
  );

  if (!allowed) return <SkyStill copy={copy} scrub={scrub} />;
  return <SkyScrubbed copy={copy} scrub={scrub} times={times} dayStart={dayStart} />;
}

type Times = { rise: number; set: number; dawn: number; dusk: number };

function SkyScrubbed({ copy, scrub, times, dayStart }: { copy: React.ReactNode; scrub: SkyScrub | null; times: Times | null; dayStart: number }) {
  const stage = useRef<HTMLElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const clock = useRef<HTMLSpanElement>(null);
  const phase = useRef<HTMLSpanElement>(null);
  const last = useRef<SkyStop | null>(null);
  const scrollYProgress = useSectionProgress(stage);

  const apply = useCallback(
    (p: number) => {
      if (!scrub || !panel.current) return;
      const s = stopAt(scrub, p);
      if (s === last.current) return;
      last.current = s;
      paint(panel.current, s);
      if (clock.current) clock.current.textContent = formatClock(s.t);
      if (phase.current) phase.current.textContent = PHASE_LABEL[s.phase] ?? "";
    },
    [scrub],
  );
  useMotionValueEvent(scrollYProgress, "change", apply);
  useEffect(() => {
    last.current = null;
    apply(scrollYProgress.get());
  }, [apply, scrollYProgress]);

  const angle = useTransform(scrollYProgress, (p) => (scrub && dayStart ? angleOf(scrub.from + p * (scrub.to - scrub.from), dayStart) : 180));

  return (
    <section ref={stage} aria-labelledby="sky-title" className="relative h-[300vh]">
      {/* the whole window takes the sky's colours while this section is pinned */}
      <div ref={panel} data-sky-panel className="sky-panel sticky top-0 flex min-h-dvh items-center bg-bg text-text">
        <div className="mx-auto grid w-full max-w-[1180px] items-center gap-8 px-5 py-10 sm:px-8 md:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
          {copy}
          <div className="flex flex-col items-center gap-5">
            <div className="relative w-[min(66vw,25rem)] [container-type:inline-size]">
              <SkyDial times={times} dayStart={dayStart} angle={angle} />
              <div aria-hidden className="absolute inset-[28%] flex flex-col items-center justify-center gap-2 text-center">
                <span ref={clock} className="font-display leading-none [font-variant-numeric:lining-nums_tabular-nums]" style={{ fontSize: "15cqw", fontWeight: 400 }}>
                  {scrub ? formatClock(scrub.from) : "--:--"}
                </span>
                <span ref={phase} className="font-mono uppercase tracking-[0.16em] text-text-muted" style={{ fontSize: "max(10px, 3.2cqw)" }}>
                  {scrub ? PHASE_LABEL[scrub.stops[0].phase] : ""}
                </span>
              </div>
            </div>
            <div aria-hidden className="flex w-[min(66vw,25rem)] items-center gap-3 font-mono text-[10px] uppercase tracking-[0.14em] text-text-faint">
              <span>{scrub ? formatClock(scrub.from) : ""}</span>
              <span className="relative h-px flex-1 bg-border-strong">
                <motion.span className="absolute inset-0 origin-left bg-text" style={{ scaleX: scrollYProgress }} />
              </span>
              <span>{scrub ? formatClock(scrub.to) : ""}</span>
            </div>
            <p className="sr-only">As you scroll, this panel goes through today from before dawn to night, in the colours Cadence uses at each hour.</p>
          </div>
        </div>
      </div>
    </section>
  );
}

function SkyDial({ times, dayStart, angle }: { times: Times | null; dayStart: number; angle: MotionValue<number> }) {
  const a = (ms: number) => angleOf(ms, dayStart);
  return (
    <svg viewBox="0 0 400 400" className="block h-auto w-full overflow-visible" aria-hidden>
      <circle cx={200} cy={200} r={R} fill="none" stroke="color-mix(in oklab, var(--urgency-near) 24%, var(--bg))" strokeWidth={10} />
      {times && (
        <>
          <path d={arc(a(times.set), a(times.rise), R)} fill="none" stroke="color-mix(in oklab, var(--text) 9%, var(--bg))" strokeWidth={10} />
          <path d={arc(a(times.dusk), a(times.dawn), R)} fill="none" stroke="color-mix(in oklab, var(--text) 16%, var(--bg))" strokeWidth={10} />
        </>
      )}
      <path d={TICKS} fill="none" stroke="var(--border-strong)" strokeWidth={1.25} />
      <g fill="var(--text-faint)" fontSize={14} fontFamily="var(--font-mono)" textAnchor="middle">
        {[0, 6, 12, 18].map((h) => {
          const [x, y] = point(180 + h * 15, R - 46);
          return (
            <text key={h} x={x} y={y + 4.5}>
              {String(h).padStart(2, "0")}
            </text>
          );
        })}
      </g>
      {/* the body rides a rotating group; the transparent disc centres its box on the dial */}
      <motion.g style={{ rotate: angle }}>
        <circle cx={200} cy={200} r={200} fill="transparent" />
        <g className="sky-sun">
          <circle cx={200} cy={200 - R} r={15} fill="var(--accent-terracotta)" />
          <circle cx={200} cy={200 - R} r={22} fill="none" stroke="var(--accent-terracotta)" strokeOpacity={0.35} strokeWidth={2} />
        </g>
        <g className="sky-moon">
          <circle cx={200} cy={200 - R} r={13} fill="var(--text)" />
          <circle cx={207} cy={200 - R - 5} r={11} fill="var(--bg)" />
        </g>
      </motion.g>
    </svg>
  );
}

/** Reduced motion: the same idea as four still panels, each in its own hour's colours. */
function SkyStill({ copy, scrub }: { copy: React.ReactNode; scrub: SkyScrub | null }) {
  const picks = scrub ? (["dawn", "day", "golden", "night"] as const).map((ph) => scrub.stops.find((s) => s.phase === ph) ?? scrub.stops[0]) : [];
  return (
    <section aria-labelledby="sky-title" className="mx-auto flex w-full max-w-[1180px] flex-col gap-10 px-5 py-28 sm:px-8">
      {copy}
      <ul className="grid grid-cols-2 gap-3 md:grid-cols-4" aria-label="Cadence at dawn, by day, at golden hour and at night">
        {picks.map((s) => (
          <li
            key={s.t}
            ref={(el) => {
              if (el) paint(el, s);
            }}
            className="flex h-40 flex-col justify-between rounded-card border border-border bg-bg p-4 text-text shadow-elev-2"
          >
            <span className="font-mono text-[11px] uppercase tracking-[0.16em] text-text-muted">{PHASE_LABEL[s.phase]}</span>
            <span className="font-display text-4xl [font-variant-numeric:lining-nums_tabular-nums]">{formatClock(s.t)}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
