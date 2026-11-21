"use client";

import { useEffect, useState } from "react";
import { RollingNumber } from "@/components/motion/rolling-number";
import { countdownParts } from "@/lib/schedule/format";

/** "03d 05h" with rolling digits; steps down to hours/minutes as the exam nears. */
export function ExamCountdown({ at, now, size = "sm", enter = false }: { at: number; now: number; size?: "sm" | "md" | "lg"; enter?: boolean }) {
  // entrance: the digits start at 00 and roll to the real values a beat later
  const [armed, setArmed] = useState(!enter);
  useEffect(() => {
    if (armed) return;
    const id = setTimeout(() => setArmed(true), 260);
    return () => clearTimeout(id);
  }, [armed]);
  const real = countdownParts(at, now);
  const parts = armed ? real : real.map((p) => ({ ...p, value: 0 }));
  const serif = size === "lg";
  const num = size === "lg" ? "font-display text-[clamp(3.25rem,6.5vw,5rem)] leading-none" : size === "md" ? "font-display text-3xl" : "text-sm";
  const unit = size === "lg" ? "ml-1 font-mono text-sm text-text-muted" : size === "md" ? "ml-0.5 text-base text-text-muted" : "ml-px text-xs text-text-muted";
  if (parts.length === 0) return <span className={num}>now</span>;
  return (
    <span className={`inline-flex items-baseline ${serif ? "gap-3" : "gap-2"}`} role="timer" aria-label={`${parts.map((p) => `${p.value} ${p.unit === "d" ? "days" : p.unit === "h" ? "hours" : "minutes"}`).join(" ")} to go`}>
      {parts.map((p) => (
        <span key={p.unit} className={`inline-flex items-baseline ${num}`} style={serif ? { fontWeight: 380 } : undefined}>
          <RollingNumber value={p.value} minDigits={p.pad} mono={!serif} />
          <span className={unit}>{p.unit}</span>
        </span>
      ))}
    </span>
  );
}
