"use client";

import { RollingNumber } from "@/components/motion/rolling-number";
import { countdownParts } from "@/lib/schedule/format";

/** "03d 05h" with rolling digits; steps down to hours/minutes as the exam nears. */
export function ExamCountdown({ at, now, size = "sm" }: { at: number; now: number; size?: "sm" | "md" | "lg" }) {
  const parts = countdownParts(at, now);
  const num = size === "lg" ? "font-display text-5xl" : size === "md" ? "font-display text-3xl" : "text-sm";
  const unit = size === "lg" ? "ml-0.5 text-xl text-text-muted" : size === "md" ? "ml-0.5 text-base text-text-muted" : "ml-px text-xs text-text-muted";
  if (parts.length === 0) return <span className={num}>now</span>;
  return (
    <span className="inline-flex items-baseline gap-2" role="timer" aria-label={`${parts.map((p) => `${p.value} ${p.unit === "d" ? "days" : p.unit === "h" ? "hours" : "minutes"}`).join(" ")} to go`}>
      {parts.map((p) => (
        <span key={p.unit} className={`inline-flex items-baseline ${num}`}>
          <RollingNumber value={p.value} minDigits={p.pad} />
          <span className={unit}>{p.unit}</span>
        </span>
      ))}
    </span>
  );
}
