"use client";

import { useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import { BorderBeam } from "@/components/motion/border-beam";
import { RollingNumber } from "@/components/motion/rolling-number";
import { springs, staggerDelay } from "@/lib/motion";
import { useMotionAllowed } from "@/lib/use-motion-allowed";
import {
  classes, DAY_END, DAY_START, deadlines, deadlinesToday, exams, HOUR, NOW, split, subjects,
} from "./data";

export type Variant = "before" | "after";

/* ---- shared bits ------------------------------------------------------- */

/** Before: plain tabular text. After: Motion+ AnimateNumber digits that roll on change. */
function Num({ value, pad = 2, variant, className = "" }: { value: number; pad?: number; variant: Variant; className?: string }) {
  if (variant === "before") return <span className={`tabular ${className}`}>{String(value).padStart(pad, "0")}</span>;
  return <RollingNumber value={value} minDigits={pad} className={className} />;
}

function Countdown({ ms, variant, large }: { ms: number; variant: Variant; large?: boolean }) {
  const { d, h } = split(ms);
  const size = large ? "text-5xl font-display" : "text-lg";
  return (
    <span className="inline-flex items-baseline gap-1.5">
      <span className={`inline-flex items-baseline ${size}`}>
        <Num value={d} variant={variant} />
        <span className={large ? "ml-0.5 text-xl text-text-muted" : "ml-px text-sm text-text-muted"}>d</span>
      </span>
      <span className={`inline-flex items-baseline ${size}`}>
        <Num value={h} variant={variant} />
        <span className={large ? "ml-0.5 text-xl text-text-muted" : "ml-px text-sm text-text-muted"}>h</span>
      </span>
    </span>
  );
}

function Ring({ value, color, size = 34, variant, delay = 0 }: { value: number; color: string; size?: number; variant: Variant; delay?: number }) {
  const r = size / 2 - 3;
  const c = size / 2;
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden>
      <circle cx={c} cy={c} r={r} fill="none" stroke="var(--border-strong)" strokeWidth={3} />
      <motion.circle
        cx={c} cy={c} r={r} fill="none" stroke={color} strokeWidth={3} strokeLinecap="round"
        transform={`rotate(-90 ${c} ${c})`}
        initial={variant === "after" ? { pathLength: 0 } : false}
        animate={{ pathLength: value }}
        transition={{ ...springs.gentle, delay }}
      />
    </svg>
  );
}

/* ---- Pulse ------------------------------------------------------------- */

function Pulse({ variant, minutes }: { variant: Variant; minutes: number }) {
  const [open, setOpen] = useState(false);
  const fraction = Math.min(1, minutes / 60);
  const upcoming = [
    { l: "Signals lab", v: `${minutes}m`, c: "var(--subject-7)" },
    { l: "HW3 due", v: "6h", c: "var(--urgency-now)" },
    { l: "Thermo exam", v: "3d", c: "var(--subject-1)" },
  ];
  const dot = (
    <span className="relative inline-flex size-5 items-center justify-center">
      {variant === "after" && (
        <svg className="absolute inset-0" viewBox="0 0 20 20" aria-hidden>
          <circle cx="10" cy="10" r="8.5" fill="none" stroke="var(--border-strong)" strokeWidth="1.5" />
          <motion.circle
            cx="10" cy="10" r="8.5" fill="none" stroke="var(--subject-7)" strokeWidth="1.5" strokeLinecap="round"
            transform="rotate(-90 10 10)" animate={{ pathLength: fraction }} transition={springs.smooth}
          />
        </svg>
      )}
      <span className="size-2.5 rounded-pill" style={{ background: "var(--subject-7)" }} />
    </span>
  );

  if (variant === "before") {
    return (
      <div className="mx-auto flex w-fit items-center gap-2.5 rounded-pill border border-border bg-surface-2 px-4 py-2 text-sm">
        {dot}
        <span>Signals</span>
        <span className="tabular text-text-muted">· {minutes} min</span>
      </div>
    );
  }
  return (
    <motion.div
      layout
      onHoverStart={() => setOpen(true)}
      onHoverEnd={() => setOpen(false)}
      transition={springs.smooth}
      className="mx-auto w-fit overflow-hidden border border-border-strong text-sm shadow-elev-3"
      style={{ borderRadius: 22, background: "color-mix(in oklab, var(--surface-3) 82%, transparent)", backdropFilter: "blur(var(--blur-l3))" }}
    >
      <motion.div layout="position" className="flex items-center gap-2.5 px-4 py-2">
        {dot}
        <span>Signals</span>
        <span className="inline-flex items-baseline text-text-muted">
          · <Num value={minutes} pad={1} variant="after" className="mx-1" /> min
        </span>
      </motion.div>
      <AnimatePresence initial={false}>
        {open && (
          <motion.ul
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.16 }}
            className="flex flex-col gap-1.5 border-t border-border px-4 py-3"
          >
            {upcoming.map((u) => (
              <li key={u.l} className="flex items-center justify-between gap-8">
                <span className="flex items-center gap-2"><span className="size-2 rounded-pill" style={{ background: u.c }} />{u.l}</span>
                <span className="tabular text-text-muted">{u.v}</span>
              </li>
            ))}
          </motion.ul>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

/* ---- Timeline ---------------------------------------------------------- */

function Timeline({ now, variant }: { now: number; variant: Variant }) {
  const allowed = useMotionAllowed();
  const span = DAY_END - DAY_START;
  const pct = (ms: number) => `${(Math.min(Math.max(ms - DAY_START, 0), span) / span) * 100}%`;
  const width = (a: number, b: number) => `${((b - a) / span) * 100}%`;
  const hours = Array.from({ length: 7 }, (_, i) => 8 + i * 2);

  return (
    <div className="relative h-28 rounded-card border border-border bg-surface-1 px-5 pt-3">
      <div className="relative h-full">
        {hours.map((h) => (
          <div key={h} className="absolute top-0 h-full" style={{ left: pct(new Date(2026, 10, 16, h).getTime()) }}>
            <span className="tabular text-xs text-text-faint">{String(h).padStart(2, "0")}</span>
            <span className="absolute left-0 top-5 h-[calc(100%-1.25rem)] w-px bg-border" />
          </div>
        ))}
        {classes.map((c, i) => {
          const past = c.end <= now;
          const el = (
            <div
              key={c.id}
              className="absolute top-8 flex h-12 flex-col justify-center overflow-hidden rounded-chip px-3 text-sm"
              style={{
                left: pct(c.start), width: width(c.start, c.end),
                background: `color-mix(in oklab, ${c.color} 20%, var(--surface-2))`,
                borderLeft: `3px solid ${c.color}`,
                opacity: past ? 0.4 : 1,
              }}
            >
              <span className="truncate font-medium">{c.label}</span>
              <span className="tabular truncate text-xs text-text-muted">
                {new Date(c.start).toTimeString().slice(0, 5)}
              </span>
            </div>
          );
          return variant === "after" ? (
            <motion.div key={c.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ ...springs.smooth, delay: staggerDelay(i) }} className="contents">
              {el}
            </motion.div>
          ) : el;
        })}
        {deadlinesToday.map((d) => (
          <div key={d.id} className="absolute top-9" style={{ left: pct(d.at) }} title={d.title}>
            <span className="block size-3 rotate-45 rounded-[2px]" style={{ background: "var(--urgency-now)" }} />
          </div>
        ))}
        {/* Now line */}
        <motion.div
          className="absolute top-4 h-[calc(100%-1rem)] w-0.5 rounded-pill"
          style={{ left: pct(now), background: "var(--accent)", boxShadow: variant === "after" ? "0 0 14px 2px var(--accent)" : "none" }}
          animate={variant === "after" && allowed ? { opacity: [0.65, 1, 0.65] } : { opacity: 1 }}
          transition={variant === "after" && allowed ? { duration: 4, repeat: Infinity, ease: "easeInOut" } : { duration: 0 }}
        />
      </div>
    </div>
  );
}

/* ---- Exam rail --------------------------------------------------------- */

function ExamHero({ variant, now }: { variant: Variant; now: number }) {
  const e = exams[0];
  const card = (
    <div className="flex flex-col gap-4 rounded-card border border-border bg-surface-1 p-5">
      <div className="flex items-center justify-between">
        <span className="font-mono text-xs uppercase tracking-widest text-text-faint">Next exam</span>
        <span className="rounded-pill px-2.5 py-0.5 text-xs" style={{ background: "color-mix(in oklab, var(--urgency-near) 18%, transparent)", color: "var(--urgency-near)" }}>
          this week
        </span>
      </div>
      <div>
        <p className="text-lg">{e.subject}</p>
        <Countdown ms={e.at - now} variant={variant} large />
      </div>
      <div className="flex flex-col gap-2">
        <div className="h-1.5 overflow-hidden rounded-pill bg-surface-3">
          <motion.div
            className="h-full origin-left rounded-pill"
            style={{ background: e.color, scaleX: variant === "before" ? e.cover : undefined }}
            initial={variant === "after" ? { scaleX: 0 } : false}
            animate={{ scaleX: e.cover }}
            transition={springs.gentle}
          />
        </div>
        <p className="text-xs text-text-muted">{e.units}</p>
      </div>
      <button type="button" className="rounded-pill bg-accent px-4 py-2 text-sm font-medium text-accent-fg">
        Revise next: Unit 5
      </button>
    </div>
  );
  return variant === "after" ? <BorderBeam>{card}</BorderBeam> : card;
}

function ExamRail({ variant, now }: { variant: Variant; now: number }) {
  return (
    <aside className="flex flex-col gap-5">
      <ExamHero variant={variant} now={now} />
      <div className="flex flex-col gap-1">
        {exams.slice(1).map((e) => (
          <div key={e.id} className="flex items-center justify-between rounded-card px-3 py-2.5 hover:bg-surface-1">
            <span className="flex items-center gap-2.5 text-sm"><span className="size-2 rounded-pill" style={{ background: e.color }} />{e.subject}</span>
            <span className="text-text-muted"><Countdown ms={e.at - now} variant={variant} /></span>
          </div>
        ))}
      </div>
      <div className="flex flex-col gap-1">
        <h3 className="px-3 pb-1 font-mono text-xs uppercase tracking-widest text-text-faint">Deadlines</h3>
        {deadlines.map((d) => (
          <div key={d.id} className="flex items-center justify-between rounded-card px-3 py-2.5 hover:bg-surface-1">
            <span className="flex items-center gap-2.5 text-sm">
              <span className="size-2.5 rotate-45 rounded-[2px]" style={{ background: d.tone === "now" ? "var(--urgency-now)" : "var(--urgency-near)" }} />
              {d.title} <span className="text-text-faint">· {d.sub}</span>
            </span>
            <span className="tabular text-xs" style={{ color: d.tone === "now" ? "var(--urgency-now)" : "var(--text-muted)" }}>
              {d.at - now < 24 * HOUR ? `${Math.max(0, Math.round((d.at - now) / HOUR))}h` : `${Math.round((d.at - now) / (24 * HOUR))}d`}
            </span>
          </div>
        ))}
      </div>
    </aside>
  );
}

/* ---- Subject deck ------------------------------------------------------ */

function SubjectDeck({ variant }: { variant: Variant }) {
  return (
    <section className="flex flex-col gap-3">
      <h2 className="font-mono text-xs uppercase tracking-widest text-text-faint">Subjects</h2>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        {subjects.map((s, i) => {
          const card = (
            <div className="relative flex h-full min-h-28 flex-col justify-between overflow-hidden rounded-card border border-border bg-surface-1 p-4">
              <span className="absolute inset-y-0 left-0 w-1" style={{ background: s.color }} />
              <span className="absolute -left-10 -top-10 size-28 rounded-full opacity-25 blur-2xl" style={{ background: s.color }} />
              <div className="relative flex items-start justify-between gap-2">
                <p className="text-sm font-medium leading-snug">{s.name}</p>
                <Ring value={s.cover} color={s.color} variant={variant} delay={variant === "after" ? 0.2 + staggerDelay(i) : 0} />
              </div>
              <p className="relative text-xs text-text-muted">{s.line}</p>
            </div>
          );
          return variant === "after" ? (
            <motion.div
              key={s.id}
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              whileHover={{ y: -2 }}
              whileTap={{ scale: 0.98 }}
              transition={{ ...springs.smooth, delay: staggerDelay(i) }}
            >
              {card}
            </motion.div>
          ) : (
            <div key={s.id}>{card}</div>
          );
        })}
        <div className="flex min-h-28 items-center justify-center rounded-card border border-dashed border-border-strong text-sm text-text-faint">+ Add subject</div>
      </div>
      <div className="mt-2 flex items-center justify-between rounded-card border border-border bg-surface-1 px-4 py-3 text-sm">
        <span className="text-text-muted">Continue · <span className="text-text">Thermo — Unit 4.pdf</span> · p.37</span>
        <span className="rounded-pill bg-surface-3 px-3 py-1 text-xs">Resume</span>
      </div>
    </section>
  );
}

/* ---- Page -------------------------------------------------------------- */

export function TodayPreview({ variant }: { variant: Variant }) {
  const [now, setNow] = useState(NOW);
  const minutes = Math.max(0, Math.ceil((new Date(2026, 10, 16, 12, 14).getTime() - now) / 60_000));

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-8 py-8">
      <div className="flex items-center justify-between text-xs">
        <div className="flex gap-1 rounded-pill border border-border bg-surface-1 p-1">
          {(["before", "after"] as const).map((v) => (
            <Link
              key={v}
              href={`/dev/today-preview/${v}`}
              className={`rounded-pill px-3 py-1 capitalize ${variant === v ? "bg-accent text-accent-fg" : "text-text-muted hover:text-text"}`}
            >
              {v === "after" ? "After (Motion+)" : "Before (free Motion)"}
            </Link>
          ))}
        </div>
        <div className="flex items-center gap-2 text-text-muted">
          <span>Simulate time:</span>
          <button type="button" onClick={() => setNow((n) => n + HOUR)} className="rounded-pill border border-border px-3 py-1 hover:bg-surface-2">+1 hour</button>
          <button type="button" onClick={() => setNow((n) => n + 24 * HOUR)} className="rounded-pill border border-border px-3 py-1 hover:bg-surface-2">+1 day</button>
          <button type="button" onClick={() => setNow(NOW)} className="rounded-pill border border-border px-3 py-1 hover:bg-surface-2">Reset</button>
        </div>
      </div>

      <Pulse variant={variant} minutes={minutes} />

      <header>
        <h1 className="font-display text-4xl">Good afternoon, Sid.</h1>
        <p className="mt-1 text-text-muted">Two classes left and one submission. Thermodynamics in 3 days.</p>
      </header>

      <Timeline now={now} variant={variant} />

      <div className="grid gap-8 lg:grid-cols-[1fr_320px]">
        <SubjectDeck variant={variant} />
        <ExamRail variant={variant} now={now} />
      </div>
    </main>
  );
}
