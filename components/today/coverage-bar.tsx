"use client";

import { motion } from "motion/react";
import { springs } from "@/lib/motion";
import { useTransition } from "@/lib/use-transition";

/**
 * Exam coverage: a fill (transform-only, scaleX) over a track with one tick per unit.
 * No materials yet → a dashed ghost track, never an empty-looking bar.
 */
export function CoverageBar({ revised, total, color }: { revised: number; total: number; color: string }) {
  const t = useTransition(springs.gentle);
  if (total === 0) {
    return <div className="h-1.5 rounded-pill border border-dashed border-border-strong" aria-hidden />;
  }
  const ticks = total >= 2 && total <= 12 ? Array.from({ length: total - 1 }, (_, i) => i + 1) : [];
  return (
    <div
      className="relative h-1.5 overflow-hidden rounded-pill bg-surface-3"
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={total}
      aria-valuenow={revised}
      aria-label={`${revised} of ${total} revised`}
    >
      <motion.div
        className="h-full origin-left rounded-pill"
        style={{ background: color }}
        initial={false}
        animate={{ scaleX: revised / total }}
        transition={t}
      />
      {ticks.map((i) => (
        <span key={i} className="absolute inset-y-0 w-px bg-bg/70" style={{ left: `${(i / total) * 100}%` }} />
      ))}
    </div>
  );
}
