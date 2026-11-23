"use client";

import { motion } from "motion/react";
import { tweens } from "@/lib/motion";
import { useMotionAllowed } from "@/lib/use-motion-allowed";

/**
 * A hairline progress rule: the done part is the subject's pigment (or the accent), the rest is
 * the hatch pattern, so "not yet" never depends on colour alone. `ticks` cuts it into that many
 * equal units (a subject's units, an exam's units). The fill is a `scaleX`, so it draws in on the
 * ink tween (700 ms) and moves with transform only; with reduced motion it is simply there.
 */
export function ProgressRule({
  value,
  ticks,
  tint,
  label,
  className = "",
  thick = false,
}: {
  /** 0 to 1 */
  value: number;
  ticks?: number;
  /** a CSS colour (usually `var(--subject-3)`); the accent when omitted */
  tint?: string;
  /** what the rule measures, e.g. "Thermodynamics revised"; the percentage is added */
  label: string;
  className?: string;
  thick?: boolean;
}) {
  const allowed = useMotionAllowed();
  const v = Math.min(1, Math.max(0, Number.isFinite(value) ? value : 0));
  const pct = Math.round(v * 100);
  const n = ticks && ticks > 1 ? Math.floor(ticks) : 0;
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={pct}
      className={`relative w-full overflow-hidden rounded-pill border border-border ${thick ? "h-2" : "h-1.5"} ${className}`}
      style={{ background: "var(--hatch)" }}
    >
      <motion.span
        aria-hidden
        className="absolute inset-0 origin-left"
        style={{ background: tint ?? "var(--accent)" }}
        initial={allowed ? { scaleX: 0 } : false}
        animate={{ scaleX: v }}
        transition={allowed ? tweens.ink : { duration: 0 }}
      />
      {n > 0 &&
        Array.from({ length: n - 1 }, (_, i) => (
          <span key={i} aria-hidden className="absolute inset-y-0 w-0.5 bg-surface-1" style={{ left: `${((i + 1) / n) * 100}%` }} />
        ))}
    </div>
  );
}
