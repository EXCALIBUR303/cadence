"use client";

import { motion } from "motion/react";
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
  /** the digit count never changes (e.g. `minDigits={2}` on 0–59): drawn as transform-only digit drums */
  fixedWidth?: boolean;
}) {
  const allowed = useMotionAllowed();
  if (fixedWidth) return <DigitDrum value={value} minDigits={minDigits} className={className} mono={mono} allowed={allowed} />;
  return (
    <span
      className={`inline-flex items-center align-baseline ${className}`}
      style={{ height: "1lh" }}
    >
      <AnimateNumber
        className={mono ? "tabular" : "[font-variant-numeric:lining-nums_tabular-nums]"}
        format={{ minimumIntegerDigits: minDigits, useGrouping: false }}
        transition={allowed ? ROLL : REDUCED}
      >
        {value}
      </AnimateNumber>
    </span>
  );
}

const DIGITS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];

/**
 * A number whose digit count never changes (the centre clock), as one drum per digit: a 0–9
 * column moved with `transform` only and clipped to one line. AnimateNumber sizes its digits
 * with layout animations even when the width can't change (MotionScore flagged the clock as
 * "animation triggering layout" on Today, stage 12); a drum has no layout work at all. An
 * invisible digit holds each slot's width and baseline, so the text around it never moves.
 */
function DigitDrum({ value, minDigits, className, mono, allowed }: { value: number; minDigits: number; className: string; mono: boolean; allowed: boolean }) {
  const text = String(Math.max(0, Math.floor(value))).padStart(minDigits, "0");
  return (
    <span className={`inline-flex align-baseline ${mono ? "tabular" : "[font-variant-numeric:lining-nums_tabular-nums]"} ${className}`}>
      <span className="sr-only">{text}</span>
      {[...text].map((ch, i) => (
        <span key={text.length - i} aria-hidden className="relative inline-block [clip-path:inset(0)]" data-digit={ch}>
          <span className="invisible">0</span>
          <motion.span
            className="absolute inset-x-0 top-0 flex flex-col items-center"
            initial={false}
            animate={{ y: `${-Number(ch) * 10}%` }}
            transition={allowed ? ROLL.y : REDUCED.y}
          >
            {DIGITS.map((n) => (
              <span key={n} className="block h-[1lh]">
                {n}
              </span>
            ))}
          </motion.span>
        </span>
      ))}
    </span>
  );
}
