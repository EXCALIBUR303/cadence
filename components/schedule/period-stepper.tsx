"use client";

import { periodLabel } from "@/lib/schedule/calendar";
import { useScheduleView } from "@/lib/schedule/use-schedule-view";
import { cx } from "@/lib/cx";

const Chevron = ({ dir }: { dir: "left" | "right" }) => (
  <svg viewBox="0 0 16 16" width={14} height={14} fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d={dir === "left" ? "M10 3 5 8l5 5" : "m6 3 5 5-5 5"} />
  </svg>
);

/**
 * The stepper on Schedule (docs/v3 §6.1): the visible week or month, with previous, next and a way
 * back. It appears with the Calendar tab only, the one place with a period to move. Arrow keys
 * step while focus is inside it. It only changes the URL; nothing here edits data.
 */
export function PeriodStepper({ className }: { className?: string }) {
  const { tab, view, anchor, dated, now, step, backToToday } = useScheduleView();
  if (tab !== "calendar") return null;
  const unit = view === "week" ? "week" : "month";
  const btn = "grid size-9 place-items-center rounded-pill text-text-muted transition-colors hover:bg-surface-2 hover:text-text pointer-coarse:size-11";
  const home = !dated || periodLabel(anchor, view, now) === periodLabel(now, view, now);
  return (
    <div
      role="group"
      aria-label={`${unit === "week" ? "Week" : "Month"} shown`}
      data-period-stepper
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
      <button type="button" className={btn} aria-label={`Previous ${unit}`} onClick={() => step(-1)}><Chevron dir="left" /></button>
      <span className="tabular min-w-[8.5rem] px-1 text-center text-sm" aria-live="polite" data-period-label>{periodLabel(anchor, view, now)}</span>
      <button type="button" className={btn} aria-label={`Next ${unit}`} onClick={() => step(1)}><Chevron dir="right" /></button>
      {!home && (
        <button type="button" onClick={backToToday} className="mr-0.5 rounded-pill bg-accent-soft px-3 py-1.5 text-xs font-medium transition-colors hover:bg-surface-2 pointer-coarse:min-h-11">
          {unit === "week" ? "This week" : "This month"}
        </button>
      )}
    </div>
  );
}
