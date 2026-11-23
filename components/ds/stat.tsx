import type { ReactNode } from "react";
import { RollingNumber } from "@/components/motion/rolling-number";
import { cx } from "@/lib/cx";

const TONE = { default: "text-text", accent: "text-accent", near: "text-urgency-near", now: "text-urgency-now" } as const;

/**
 * A big figure with its label and a line of context: "46%  /  Semester  /  week 8 of 17".
 * A number value rolls (RollingNumber, no layout shift); a string is set as given ("12:14").
 * Tone is colour with a word next to it (the `detail`), never colour alone.
 */
export function Stat({
  value,
  unit,
  label,
  detail,
  tone = "default",
  className,
}: {
  value: number | string;
  /** "%", "d", "h" */
  unit?: string;
  label: string;
  detail?: ReactNode;
  tone?: keyof typeof TONE;
  className?: string;
}) {
  return (
    <div className={cx("flex min-w-0 flex-col gap-1", className)}>
      <span className="type-label">{label}</span>
      <span className={cx("type-figure text-[clamp(2rem,4vw,3rem)]", TONE[tone])}>
        {typeof value === "number" ? <RollingNumber value={value} mono={false} /> : value}
        {unit && <span className="tabular ml-1 text-sm text-text-muted">{unit}</span>}
      </span>
      {detail && <span className="text-sm text-text-muted">{detail}</span>}
    </div>
  );
}
