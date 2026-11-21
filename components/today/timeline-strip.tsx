"use client";

import { motion, useInView } from "motion/react";
import Link from "next/link";
import { useRef } from "react";
import { useMotionAllowed } from "@/lib/use-motion-allowed";
import { formatClock } from "@/lib/schedule/format";
import type { StripClass, WeekDay } from "@/lib/today/model";

export type { StripClass } from "@/lib/today/model";

/** Shared-layout id: onboarding's horizon line becomes this strip during the assembly. */
export const TIMELINE_LAYOUT_ID = "today-timeline";

const DAY_START_H = 8;
const DAY_END_H = 20;

/** Pixel-free geometry for one day: % positions across 08:00–20:00. */
function dayGeometry(dayMs: number) {
  const d = new Date(dayMs);
  const at = (h: number, m = 0) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), h, m).getTime();
  const start = at(DAY_START_H);
  const span = at(DAY_END_H) - start;
  return {
    at,
    start,
    span,
    pct: (ms: number) => `${(Math.min(Math.max(ms - start, 0), span) / span) * 100}%`,
    width: (a: number, b: number) => `${(Math.max(0, Math.min(b, start + span) - Math.max(a, start)) / span) * 100}%`,
    contains: (ms: number) => ms >= start && ms <= start + span,
  };
}

const HOURS = Array.from({ length: (DAY_END_H - DAY_START_H) / 2 + 1 }, (_, i) => DAY_START_H + i * 2);

/**
 * Today's timeline (08:00–20:00): class capsules in subject colour, deadline pins, a
 * glowing Now line, and a breathing glow on the class in progress. With no timetable it
 * shows a ghost week and a "build it" prompt (never an empty box).
 */
export function TimelineStrip({
  now,
  classes,
  pins,
  hasTimetable,
}: {
  now: number;
  classes: StripClass[];
  pins: { id: string; title: string; at: number }[];
  hasTimetable: boolean;
}) {
  const motionAllowed = useMotionAllowed();
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref);
  // Ambient loops (Now line, current-class glow) only run while the strip is on screen.
  const allowed = motionAllowed && inView;
  const g = dayGeometry(now);

  // Ghost week: believable example capsules, clearly not real data.
  const ghost: StripClass[] = [
    { id: "g1", subjectId: "", title: "Lecture", start: g.at(9), end: g.at(10, 30), color: "var(--border-strong)" },
    { id: "g2", subjectId: "", title: "Lab", start: g.at(11, 30), end: g.at(13, 30), color: "var(--border-strong)" },
    { id: "g3", subjectId: "", title: "Tutorial", start: g.at(15), end: g.at(16), color: "var(--border-strong)" },
  ];
  const shown = hasTimetable ? classes : ghost;

  return (
    <motion.div
      ref={ref}
      layoutId={TIMELINE_LAYOUT_ID}
      className="relative h-28 border border-border bg-surface-1 px-5 pt-3"
      style={{ borderRadius: "var(--radius-card)" }}
      aria-label={hasTimetable ? "Today's classes" : "No timetable yet"}
    >
      <div className="relative h-full">
        {HOURS.map((h) => (
          <div key={h} className="absolute top-0 h-full" style={{ left: g.pct(g.at(h)) }} aria-hidden>
            <span className="tabular text-xs text-text-faint">{String(h).padStart(2, "0")}</span>
            <span className="absolute left-0 top-5 h-[calc(100%-1.25rem)] w-px bg-border" />
          </div>
        ))}

        {shown.map((c) => {
          const past = hasTimetable && c.end <= now;
          const current = hasTimetable && c.start <= now && now < c.end;
          return (
            <div
              key={c.id}
              data-subject={hasTimetable ? c.subjectId : undefined}
              style={{ "--tint": c.color, left: g.pct(c.start), width: g.width(c.start, c.end) } as React.CSSProperties}
              className="absolute top-8 h-12 transition-opacity duration-150"
            >
              {current && allowed && (
                <motion.span
                  aria-hidden
                  className="absolute -inset-1 rounded-card blur-md"
                  style={{ background: c.color }}
                  animate={{ opacity: [0.12, 0.32, 0.12] }}
                  transition={{ duration: 4, repeat: Infinity, ease: "easeInOut" }}
                />
              )}
              <div
                className="relative flex h-full flex-col justify-center overflow-hidden rounded-chip px-3 text-sm"
                style={{
                  background: hasTimetable ? `color-mix(in oklab, ${c.color} 20%, var(--surface-2))` : "transparent",
                  border: hasTimetable ? undefined : "1px dashed var(--border-strong)",
                  borderLeft: hasTimetable ? `3px solid ${c.color}` : undefined,
                  opacity: past ? 0.4 : hasTimetable ? 1 : 0.55,
                }}
                aria-current={current ? "time" : undefined}
                aria-hidden={!hasTimetable || undefined}
              >
                <span className={`truncate ${hasTimetable ? "font-medium" : "text-text-faint"}`}>{c.title}</span>
                <span className="tabular truncate text-xs text-text-muted">{formatClock(c.start)}</span>
              </div>
            </div>
          );
        })}

        {hasTimetable &&
          pins
            .filter((p) => g.contains(p.at))
            .map((p) => (
              <div key={p.id} className="absolute top-[2.4rem] -translate-x-1/2" style={{ left: g.pct(p.at) }} title={`${p.title} · ${formatClock(p.at)}`}>
                <span className="block size-3 rotate-45 rounded-[2px]" style={{ background: "var(--urgency-now)" }} />
                <span className="sr-only">
                  {p.title} due at {formatClock(p.at)}
                </span>
              </div>
            ))}

        {g.contains(now) && (
          <motion.div
            aria-hidden
            className="absolute top-4 h-[calc(100%-1rem)] w-0.5 rounded-pill bg-accent"
            style={{ left: g.pct(now), boxShadow: "0 0 12px 1px var(--accent)" }}
            animate={allowed ? { opacity: [0.65, 1, 0.65] } : { opacity: 1 }}
            transition={allowed ? { duration: 4, repeat: Infinity, ease: "easeInOut" } : { duration: 0 }}
          />
        )}

        {!hasTimetable && (
          <div className="absolute inset-0 flex items-center justify-center pt-4">
            <Link
              href="/schedule"
              className="rounded-pill border border-border-strong bg-surface-2 px-4 py-2 text-sm shadow-elev-2 transition-colors hover:bg-surface-3"
            >
              Build your timetable · 2 min
            </Link>
          </div>
        )}
      </div>
    </motion.div>
  );
}

/** Week view: seven compact rows (rolling from today), same 08–20 scale. */
export function WeekGrid({ week, now }: { week: WeekDay[]; now: number }) {
  return (
    <div className="flex flex-col gap-1 border border-border bg-surface-1 p-3" style={{ borderRadius: "var(--radius-card)" }} aria-label="This week's classes">
      {week.map((day) => {
        const g = dayGeometry(day.date);
        return (
          <div key={day.date} className="grid grid-cols-[3.5rem_1fr] items-center gap-3">
            <span className={`tabular text-xs ${day.isToday ? "text-text" : "text-text-faint"}`}>{day.label}</span>
            <div className="relative h-8 rounded-chip bg-surface-2/60">
              {[10, 12, 14, 16, 18].map((h) => (
                <span key={h} className="absolute inset-y-1 w-px bg-border" style={{ left: g.pct(g.at(h)) }} aria-hidden />
              ))}
              {day.classes.map((c) => (
                <div
                  key={c.id}
                  className="absolute inset-y-1 flex items-center overflow-hidden rounded-[6px] px-2 text-xs"
                  style={{
                    left: g.pct(c.start),
                    width: g.width(c.start, c.end),
                    background: `color-mix(in oklab, ${c.color} 24%, var(--surface-3))`,
                    borderLeft: `2px solid ${c.color}`,
                    opacity: day.isToday && c.end <= now ? 0.45 : 1,
                  }}
                  title={`${c.title} · ${formatClock(c.start)}–${formatClock(c.end)}`}
                >
                  <span className="truncate">{c.title}</span>
                </div>
              ))}
              {day.isToday && g.contains(now) && (
                <span className="absolute inset-y-0 w-0.5 rounded-pill bg-accent" style={{ left: g.pct(now) }} aria-hidden />
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
