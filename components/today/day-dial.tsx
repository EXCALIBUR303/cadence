"use client";

import { motion } from "motion/react";
import Link from "next/link";
import { useState } from "react";
import { tweens } from "@/lib/motion";
import { useSubjectFocusProps } from "@/lib/today/focus";
import { formatClock } from "@/lib/schedule/format";
import type { StripClass } from "@/lib/today/model";
import { ClassPopover } from "./ribbon-popover";

/** The dial's frame (viewBox units). The half-circle is the day, left (08:00) to right (20:00). */
const W = 340;
const H = 196;
const CX = W / 2;
const CY = 168;
const R = 128;
const DAY_START_H = 8;
const DAY_END_H = 20;

const point = (frac: number, r = R): [number, number] => {
  const a = Math.PI * (1 - Math.min(Math.max(frac, 0), 1)); // π (left) → 0 (right), over the top
  return [CX + r * Math.cos(a), CY - r * Math.sin(a)];
};
const arc = (f0: number, f1: number, r = R) => {
  const [x0, y0] = point(f0, r);
  const [x1, y1] = point(f1, r);
  return `M${x0.toFixed(2)} ${y0.toFixed(2)}A${r} ${r} 0 0 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`;
};

function ArcButton({
  c,
  frac,
  now,
  open,
  onOpenChange,
  onSkip,
  onRestore,
  interactive,
  enter,
  order,
}: {
  enter: boolean;
  /** position among today's arcs, for the draw-in stagger */
  order: number;
  c: StripClass;
  frac: (ms: number) => number;
  now: number;
  interactive: boolean;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSkip: (slotId: string, date: string) => void;
  onRestore: (exceptionId: string) => void;
}) {
  const focus = useSubjectFocusProps(c.subjectId, "dial");
  const f0 = frac(c.start);
  const f1 = Math.max(frac(c.end), f0 + 0.012);
  const skipped = c.status === "cancelled";
  const past = !skipped && c.end <= now;
  const current = !skipped && c.start <= now && now < c.end;
  const d = arc(f0, f1);
  // entrance: the arc is drawn on (not for dashed, skipped arcs: those just fade up)
  const draw = enter && !skipped ? { initial: { pathLength: 0 }, animate: { pathLength: 1 }, transition: { ...tweens.ink, delay: 0.2 + order * 0.04 } } : enter ? { initial: { opacity: 0 }, animate: { opacity: 1 }, transition: { delay: 0.2 + order * 0.04 } } : {};
  const arcStyle = {
    fill: "none",
    stroke: c.color,
    strokeWidth: 14,
    strokeLinecap: "butt" as const,
    strokeDasharray: skipped ? "2 5" : undefined,
    strokeOpacity: skipped ? 0.45 : past ? 0.4 : current ? 0.35 : 0.9,
  };
  return (
    <g data-subject={c.subjectId} style={{ "--tint": c.color } as React.CSSProperties} className="transition-opacity duration-150" {...focus}>
      {interactive ? (
        <ClassPopover cls={c} open={open} onOpenChange={onOpenChange} onSkip={onSkip} onRestore={onRestore}>
          <motion.path
            d={d}
            {...draw}
            role="button"
            tabIndex={0}
            aria-label={`${c.title}, ${formatClock(c.start)} to ${formatClock(c.end)}${skipped ? ", skipped" : ""}`}
            {...arcStyle}
            className="cursor-pointer outline-none transition-[stroke-width] focus-visible:[stroke-width:18] hover:[stroke-width:17]"
          />
        </ClassPopover>
      ) : (
        <motion.path d={d} aria-hidden {...draw} {...arcStyle} />
      )}
      {current && (
        // the part of this class already gone, in full colour
        <motion.path d={arc(f0, Math.min(Math.max(frac(now), f0), f1))} fill="none" stroke={c.color} strokeWidth={14} strokeLinecap="butt" pointerEvents="none" initial={enter ? { opacity: 0 } : false} animate={{ opacity: 1 }} transition={{ delay: 0.45 }} />
      )}
    </g>
  );
}

/**
 * The Day Dial: the day as a half-circle sundial. Each class is an arc in its subject's colour
 * (past ones faded, the current one filling as it elapses), deadlines due today are diamonds on
 * the outer rim, and a small sun marks now. It is the dashboard's one illustration, and it is
 * data: arcs are buttons that open the same popover as the Ribbon and take part in linked
 * highlighting. Static: it moves only when the clock does.
 */
export function DayDial({
  now,
  classes,
  pins,
  hasTimetable,
  onSkip,
  onRestore,
  interactive = true,
  enter = false,
  className = "",
}: {
  now: number;
  classes: StripClass[];
  pins: { id: string; title: string; at: number }[];
  hasTimetable: boolean;
  onSkip: (slotId: string, date: string) => void;
  onRestore: (exceptionId: string) => void;
  /** false in onboarding's hand-off: the same picture, no popovers */
  interactive?: boolean;
  /** play the entrance: the rule draws, the arcs follow in time order, the sun appears last */
  enter?: boolean;
  className?: string;
}) {
  const [openId, setOpenId] = useState<string | null>(null);
  const day = new Date(now);
  const at = (h: number) => new Date(day.getFullYear(), day.getMonth(), day.getDate(), h).getTime();
  const start = at(DAY_START_H);
  const span = at(DAY_END_H) - start;
  const frac = (ms: number) => Math.min(Math.max((ms - start) / span, 0), 1);
  const nowIn = now >= start && now <= start + span;
  const next = classes.find((c) => c.status !== "cancelled" && c.end > now);
  const [sx, sy] = point(frac(now), R + 22);

  return (
    <figure className={className} aria-label="Today as a dial">
      <svg viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full overflow-visible" role="group">
        {/* the day's rule, hour ticks every hour (longer every four), labels at 08 · 12 · 16 · 20 */}
        <motion.path d={arc(0, 1)} fill="none" stroke="var(--border-strong)" strokeWidth={1} initial={enter ? { pathLength: 0 } : false} animate={{ pathLength: 1 }} transition={{ ...tweens.ink, delay: 0.12 }} />
        {Array.from({ length: DAY_END_H - DAY_START_H + 1 }, (_, i) => {
          const f = i / (DAY_END_H - DAY_START_H);
          const long = i % 4 === 0;
          const [x0, y0] = point(f, R - 12);
          const [x1, y1] = point(f, R - (long ? 21 : 17));
          const [lx, ly] = point(f, R - 33);
          return (
            <g key={i} aria-hidden>
              <line x1={x0} y1={y0} x2={x1} y2={y1} stroke="var(--border-strong)" strokeWidth={1} />
              {long && (
                <text x={lx} y={ly + 3} textAnchor="middle" fill="var(--text-faint)" fontSize={10} fontFamily="var(--font-mono)">
                  {String(DAY_START_H + i).padStart(2, "0")}
                </text>
              )}
            </g>
          );
        })}

        {!hasTimetable && <path d={arc(0.04, 0.96)} fill="none" stroke="var(--border-strong)" strokeWidth={14} strokeDasharray="1 7" strokeLinecap="round" opacity={0.7} />}

        {hasTimetable &&
          classes.map((c, i) => (
            <ArcButton
              key={c.id}
              enter={enter}
              order={i}
              c={c}
              frac={frac}
              now={now}
              interactive={interactive}
              open={openId === c.id}
              onOpenChange={(o) => setOpenId(o ? c.id : openId === c.id ? null : openId)}
              onSkip={onSkip}
              onRestore={onRestore}
            />
          ))}

        {hasTimetable &&
          pins
            .filter((p) => p.at >= start && p.at <= start + span)
            .map((p) => {
              const [px, py] = point(frac(p.at), R + 14);
              return (
                <g key={p.id} transform={`translate(${px.toFixed(2)} ${py.toFixed(2)}) rotate(45)`}>
                  <title>{`${p.title} · due ${formatClock(p.at)}`}</title>
                  <rect x={-4} y={-4} width={8} height={8} rx={1.5} fill="var(--urgency-now)" />
                </g>
              );
            })}

        {nowIn && (
          <motion.g aria-hidden initial={enter ? { opacity: 0 } : false} animate={{ opacity: 1 }} transition={{ delay: 0.5, duration: 0.3 }}>
            <circle cx={sx} cy={sy} r={9} fill="var(--bg)" stroke="var(--urgency-near)" strokeWidth={1.5} />
            <circle cx={sx} cy={sy} r={4.5} fill="var(--urgency-near)" />
          </motion.g>
        )}

        {/* the middle of the dial: what's next */}
        <text x={CX} y={CY - 18} textAnchor="middle" fill="var(--text-faint)" fontSize={9.5} fontFamily="var(--font-mono)" letterSpacing="1.6">
          {hasTimetable ? (next ? (next.start <= now ? "NOW" : "NEXT") : "TODAY") : ""}
        </text>
        <text x={CX} y={CY + 6} textAnchor="middle" fill="var(--text)" fontSize={22} fontFamily="var(--font-display)" style={{ fontWeight: 450 }}>
          {hasTimetable ? (next ? formatClock(next.start <= now ? now : next.start) : "clear") : ""}
        </text>
      </svg>
      {!hasTimetable && (
        <figcaption className="-mt-10 text-center text-sm">
          <Link href="/schedule" className="text-text-muted underline-offset-4 hover:text-text hover:underline">
            Build your week →
          </Link>
        </figcaption>
      )}
    </figure>
  );
}
