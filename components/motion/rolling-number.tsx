"use client";

import { AnimateNumber } from "motion-plus/react";
import { useMotionAllowed } from "@/lib/use-motion-allowed";

/**
 * The one way Cadence shows a changing number (countdowns, Pulse minutes,
 * coverage, study time). Wraps Motion+ AnimateNumber with three fixes:
 *
 * 1. No layout shift. AnimateNumber forces `line-height: 1` and pads its fade
 *    mask by 0.15em, so its box never matches the text around it (+12.8px on a
 *    64px countdown, -1.6px on 18px rows). The outer span is pinned to exactly
 *    one line of the *parent's* line-height (`height: 1lh`) and centres the
 *    digits inside it; the mask overflows harmlessly (it is transparent).
 * 2. Tabular digits so widths don't jitter while rolling.
 * 3. Reduced motion: digits swap with a 120ms fade, no spin, no width tween.
 *
 * Screen readers get the plain value (AnimateNumber renders a visually hidden copy).
 */
const ROLL = {
  y: { type: "spring", visualDuration: 0.45, bounce: 0.15 },
  layout: { type: "spring", visualDuration: 0.3, bounce: 0 },
  opacity: { duration: 0.2, ease: "linear" },
} as const;

/** Fixed-width numbers (a zero-padded clock) never change width: don't tween it (no layout work). */
const ROLL_FIXED = { ...ROLL, layout: { duration: 0 } } as const;

const REDUCED = {
  y: { duration: 0 },
  layout: { duration: 0 },
  opacity: { duration: 0.12, ease: "linear" },
} as const;

export function RollingNumber({
  value,
  minDigits = 1,
  className = "",
  mono = true,
  fixedWidth = false,
}: {
  value: number;
  /** Zero-pad to this many integer digits (e.g. 2 → "03"). */
  minDigits?: number;
  className?: string;
  /** Geist Mono digits (default), or the surrounding font with lining tabular figures (the serif countdown). */
  mono?: boolean;
  /** the digit count never changes (e.g. `minDigits={2}` on 0–59): skip the width tween */
  fixedWidth?: boolean;
}) {
  const allowed = useMotionAllowed();
  return (
    <span
      className={`inline-flex items-center align-baseline ${className}`}
      style={{ height: "1lh" }}
    >
      <AnimateNumber
        className={mono ? "tabular" : "[font-variant-numeric:lining-nums_tabular-nums]"}
        format={{ minimumIntegerDigits: minDigits, useGrouping: false }}
        transition={allowed ? (fixedWidth ? ROLL_FIXED : ROLL) : REDUCED}
      >
        {value}
      </AnimateNumber>
    </span>
  );
}
