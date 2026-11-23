"use client";

import { useState } from "react";
import * as Switch from "@radix-ui/react-switch";
import { motion } from "motion/react";
import { usePrefs } from "@/lib/prefs";
import { springs, durations, easings, type SpringName } from "@/lib/motion";
import { useTransition } from "@/lib/use-transition";
import { RevealText } from "@/components/motion/reveal-text";
import { useMagnetic } from "@/components/motion/use-magnetic";
import { DsShowcase } from "@/components/dev/ds-showcase";

function AlmanacSamples() {
  const [run, setRun] = useState(0);
  const [magRef, magStyle] = useMagnetic<HTMLButtonElement>();
  return (
    <div className="flex flex-col gap-5 rounded-panel border border-border bg-surface-1 p-6 shadow-elev-2">
      <p className="font-display text-5xl leading-[0.98] tracking-tight" style={{ fontWeight: 420 }}>
        <RevealText key={run}>Good morning, Sid.</RevealText>
      </p>
      <p className="font-display text-lg italic text-text-muted">Friday 21 November · the unit tests are in three days.</p>
      <div className="flex items-baseline gap-2">
        <span className="font-display text-7xl leading-none tabular-nums" style={{ fontWeight: 380 }}>03</span>
        <span className="tabular text-sm text-text-muted">d</span>
        <span className="font-display text-7xl leading-none tabular-nums" style={{ fontWeight: 380 }}>05</span>
        <span className="tabular text-sm text-text-muted">h</span>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <motion.button
          ref={magRef}
          style={magStyle}
          type="button"
          className="rounded-card px-5 py-3 text-sm font-medium"
          // terracotta CTA: the field accent, whatever it is, on paper
          onClick={() => setRun((n) => n + 1)}
        >
          <span className="rounded-card bg-accent px-5 py-3 text-accent-fg">Replay the reveal</span>
        </motion.button>
        <span className="text-xs text-text-faint">Magnetic on a fine pointer; plain with reduced motion.</span>
      </div>
    </div>
  );
}

const surfaces = ["bg", "surface-1", "surface-2", "surface-3"] as const;
const texts = ["text", "text-muted", "text-faint"] as const;
const signals = [
  ["accent", "accent"],
  ["urgency-near", "urgency near (≤7d)"],
  ["urgency-now", "urgency now (≤1d)"],
  ["danger", "danger (errors only)"],
] as const;
const subjects = Array.from({ length: 10 }, (_, i) => `subject-${i + 1}`);

const scale = [
  ["5xl", "text-5xl font-display", "Display 4rem"],
  ["4xl", "text-4xl font-display", "Display 3rem"],
  ["3xl", "text-3xl font-display", "Heading 2.25rem"],
  ["2xl", "text-2xl", "Heading 1.75rem"],
  ["xl", "text-xl", "Subheading 1.375rem"],
  ["lg", "text-lg", "Lead 1.125rem"],
  ["base", "text-base", "Body 1rem — the quick brown fox jumps over the lazy dog"],
  ["sm", "text-sm", "Small 0.875rem — secondary information"],
  ["xs", "text-xs", "Caption 0.75rem — metadata"],
] as const;

function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="flex flex-col gap-4">
      <h2 className="font-mono text-xs uppercase tracking-widest text-text-faint">
        {title}
      </h2>
      {children}
    </section>
  );
}

function Toggle({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <label className="flex items-center gap-3 text-sm text-text-muted">
      <Switch.Root
        checked={checked}
        onCheckedChange={onChange}
        className="relative h-6 w-11 rounded-pill border border-border-strong bg-surface-2 transition-colors data-[state=checked]:bg-accent"
      >
        <Switch.Thumb className="block size-4 translate-x-1 rounded-pill bg-text transition-transform data-[state=checked]:translate-x-6 data-[state=checked]:bg-accent-fg" />
      </Switch.Root>
      {label}
    </label>
  );
}

function SpringDemo({ name }: { name: SpringName }) {
  const [on, setOn] = useState(false);
  const s = springs[name];
  const transition = useTransition(name);
  return (
    <button
      type="button"
      onClick={() => setOn((v) => !v)}
      className="flex flex-col gap-3 rounded-card border border-border bg-surface-1 p-5 text-left hover:bg-surface-2"
    >
      <div className="flex items-baseline justify-between">
        <span className="text-sm font-medium">{name}</span>
        <span className="font-mono text-xs text-text-faint">
          k{s.stiffness} · d{s.damping}
        </span>
      </div>
      <div className="relative h-10 rounded-chip bg-bg">
        <motion.div
          className="absolute left-1 top-1 size-8 rounded-chip bg-accent"
          animate={{ x: on ? 160 : 0, opacity: on ? 1 : 0.55 }}
          transition={transition}
        />
      </div>
      <span className="text-xs text-text-faint">click to play</span>
    </button>
  );
}

function TweenDemo({
  label,
  ease,
  duration,
}: {
  label: string;
  ease: readonly [number, number, number, number];
  duration: number;
}) {
  const [on, setOn] = useState(false);
  const transition = useTransition({ duration, ease: [...ease] });
  return (
    <button
      type="button"
      onClick={() => setOn((v) => !v)}
      className="flex flex-col gap-3 rounded-card border border-border bg-surface-1 p-5 text-left hover:bg-surface-2"
    >
      <div className="flex items-baseline justify-between">
        <span className="text-sm font-medium">{label}</span>
        <span className="font-mono text-xs text-text-faint">
          {Math.round(duration * 1000)}ms
        </span>
      </div>
      <div className="relative h-10 rounded-chip bg-bg">
        <motion.div
          className="absolute left-1 top-1 size-8 rounded-chip bg-subject-6"
          animate={{ x: on ? 160 : 0, opacity: on ? 1 : 0.55 }}
          transition={transition}
        />
      </div>
    </button>
  );
}

export function TokensDemo() {
  const { theme, setTheme, reducedMotion, setReducedMotion } = usePrefs();

  return (
    <main className="mx-auto flex w-full max-w-5xl flex-col gap-12 px-8 py-12">
      <header className="flex flex-col gap-6">
        <div>
          <p className="font-mono text-xs uppercase tracking-widest text-text-faint">
            Cadence · dev
          </p>
          <h1 className="font-display text-4xl">Design tokens</h1>
        </div>
        <div className="flex flex-wrap gap-8 rounded-card border border-border bg-surface-1 p-5">
          <Toggle
            label={`Theme: ${theme}`}
            checked={theme === "light"}
            onChange={(v) => setTheme(v ? "light" : "dark")}
          />
          <Toggle
            label="Reduce motion"
            checked={reducedMotion}
            onChange={setReducedMotion}
          />
        </div>
      </header>

      <Section title="Surfaces — lighter as they rise">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {surfaces.map((s) => (
            <div
              key={s}
              className="flex h-24 items-end rounded-card border border-border p-3 font-mono text-xs text-text-muted"
              style={{ background: `var(--${s})` }}
            >
              {s}
            </div>
          ))}
        </div>
      </Section>

      <Section title="Text & signals">
        <div className="grid gap-3 rounded-card border border-border bg-surface-1 p-5 sm:grid-cols-2">
          {texts.map((t) => (
            <p key={t} style={{ color: `var(--${t})` }}>
              {t} — Entropy of an isolated system
            </p>
          ))}
          {signals.map(([v, label]) => (
            <p key={v} style={{ color: `var(--${v})` }}>
              {label} — 3 days to Thermodynamics
            </p>
          ))}
          <p className="sm:col-span-2">
            <span className="inline-flex rounded-pill bg-accent px-4 py-1.5 text-sm font-medium text-accent-fg">
              Primary action
            </span>
          </p>
        </div>
      </Section>

      <Section title="Subject identity palette (10)">
        <div className="grid grid-cols-5 gap-3 sm:grid-cols-10">
          {subjects.map((s) => (
            <div key={s} className="flex flex-col gap-2">
              <div
                className="h-14 rounded-card"
                style={{ background: `var(--${s})` }}
              />
              <span className="font-mono text-[10px] text-text-faint">{s}</span>
            </div>
          ))}
        </div>
      </Section>

      <Section title="Type — Geist · Newsreader · Geist Mono">
        <div className="flex flex-col gap-3 rounded-card border border-border bg-surface-1 p-6">
          {scale.map(([k, cls, sample]) => (
            <div key={k} className="flex items-baseline gap-4">
              <span className="w-10 shrink-0 font-mono text-xs text-text-faint">
                {k}
              </span>
              <span className={cls}>{sample}</span>
            </div>
          ))}
          <div className="flex items-baseline gap-4">
            <span className="w-10 shrink-0 font-mono text-xs text-text-faint">
              mono
            </span>
            <span className="tabular text-2xl">03d 14:25 · p.37 / 112</span>
          </div>
        </div>
      </Section>

      <Section title="The Almanac — Newsreader, RevealText, useMagnetic">
        <AlmanacSamples />
      </Section>

      <Section title="Spacing · radius">
        <div className="flex flex-wrap items-end gap-4 rounded-card border border-border bg-surface-1 p-5">
          {[4, 8, 12, 16, 20, 24, 32, 40, 48, 64, 80].map((n) => (
            <div key={n} className="flex flex-col items-center gap-2">
              <div className="rounded-sm bg-accent-soft" style={{ width: n, height: n, outline: "1px solid var(--accent)" }} />
              <span className="font-mono text-[10px] text-text-faint">{n}</span>
            </div>
          ))}
        </div>
        <div className="flex flex-wrap gap-4">
          {[
            ["chip 6", "rounded-chip"],
            ["card 10", "rounded-card"],
            ["panel 14", "rounded-panel"],
            ["pill", "rounded-pill"],
          ].map(([l, c]) => (
            <div
              key={l}
              className={`flex h-16 w-28 items-center justify-center border border-border-strong bg-surface-2 font-mono text-xs text-text-muted ${c}`}
            >
              {l}
            </div>
          ))}
        </div>
      </Section>

      <Section title="Elevation L0–L3 (blur only at L3)">
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          <div className="flex h-28 items-end rounded-card bg-bg p-3 font-mono text-xs text-text-muted ring-1 ring-border">
            L0 page
          </div>
          <div className="flex h-28 items-end rounded-card border border-border bg-surface-1 p-3 font-mono text-xs text-text-muted">
            L1 card
          </div>
          <div className="flex h-28 items-end rounded-card border border-border-strong bg-surface-2 p-3 font-mono text-xs text-text-muted shadow-elev-2">
            L2 raised
          </div>
          <div
            className="flex h-28 items-end rounded-card border border-border-strong p-3 font-mono text-xs text-text-muted shadow-elev-3"
            style={{
              background: "color-mix(in oklab, var(--surface-3) 80%, transparent)",
              backdropFilter: "blur(var(--blur-l3))",
            }}
          >
            L3 overlay
          </div>
        </div>
      </Section>

      <Section title="Springs — snappy · smooth · gentle">
        <div className="grid gap-4 sm:grid-cols-3">
          {(Object.keys(springs) as SpringName[]).map((n) => (
            <SpringDemo key={n} name={n} />
          ))}
        </div>
        <p className="text-xs text-text-faint">
          With “Reduce motion” on, the box stays put and only a 120ms opacity
          fade remains — no spring, no travel.
        </p>
      </Section>

      <Section title="Tweens — easing & duration">
        <div className="grid gap-4 sm:grid-cols-3">
          <TweenDemo label="out-expo · ui" ease={easings.outExpo} duration={durations.ui} />
          <TweenDemo label="in-quart · exit" ease={easings.inQuart} duration={durations.ui * 0.7} />
          <TweenDemo label="in-out · screen" ease={easings.inOut} duration={durations.screen} />
        </div>
      </Section>

      <Section title="Loading skeleton">
        <div className="skeleton h-20 w-full" />
      </Section>

      <DsShowcase />
    </main>
  );
}
