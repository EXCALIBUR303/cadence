"use client";

import { format } from "date-fns";
import { useRef } from "react";
import { relativeDayLabel } from "@/lib/today/date-view";
import { useViewDate } from "@/lib/today/use-view-date";
import { cx } from "@/lib/cx";

const Chevron = ({ dir }: { dir: "left" | "right" }) => (
  <svg viewBox="0 0 16 16" width={14} height={14} fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d={dir === "left" ? "M10 3 5 8l5 5" : "m6 3 5 5-5 5"} />
  </svg>
);

/**
 * The day stepper: previous day, the day shown, next day, and a way back to today. Arrow keys
 * step while focus is inside it. It only changes `?date=`; nothing here edits data.
 */
export function DateStepper({ className }: { className?: string }) {
  const { now, viewing, step, today } = useViewDate();
  const ref = useRef<HTMLDivElement>(null);
  if (!now) return null;
  const day = viewing ?? now;
  const label = relativeDayLabel(day, now);
  const btn = "grid size-9 place-items-center rounded-pill text-text-muted transition-colors hover:bg-surface-2 hover:text-text pointer-coarse:size-11";
  return (
    <div
      ref={ref}
      role="group"
      aria-label="Day shown"
      data-date-stepper
      onKeyDown={(e) => {
        if (e.key === "ArrowLeft") {
          e.preventDefault();
          step(-1);
        } else if (e.key === "ArrowRight") {
          e.preventDefault();
          step(1);
        }
      }}
      className={cx("flex items-center gap-0.5 rounded-pill border border-border bg-surface-1 p-0.5", className)}
    >
      <button type="button" className={btn} aria-label="Previous day" onClick={() => step(-1)}><Chevron dir="left" /></button>
      <span className="tabular min-w-[6.5rem] px-1 text-center text-sm" aria-live="polite" data-date-label title={format(day, "EEEE d MMMM yyyy")}>{label}</span>
      <button type="button" className={btn} aria-label="Next day" onClick={() => step(1)}><Chevron dir="right" /></button>
      {viewing !== undefined && (
        <button type="button" onClick={today} className="mr-0.5 rounded-pill bg-accent-soft px-3 py-1.5 text-xs font-medium transition-colors hover:bg-surface-2 pointer-coarse:min-h-11">Today</button>
      )}
    </div>
  );
}
