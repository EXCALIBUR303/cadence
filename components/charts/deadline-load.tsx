"use client";

import type { DeadlineLoad } from "@/lib/analytics";
import { ChartFrame, type LegendItem } from "./chart-frame";
import { dayLabel } from "./format";
import { deadlineSummary } from "@/lib/analytics/summary";

const LEGEND: LegendItem[] = [
  { label: "Due", color: "var(--accent)" },
  { label: "Late", color: "var(--urgency-now)" },
  { label: "Done", color: "var(--surface-2)" },
];

/** The next N days as a ruler, with a diamond for every deadline (filled: due, red: late, hollow: done). */
export function DeadlineLoadChart({ load, testId = "deadline-load" }: { load: DeadlineLoad; testId?: string }) {
  const total = load.overdueEarlier + load.days.reduce((n, d) => n + d.due + d.overdue + d.done, 0);
  const diamond = (kind: "due" | "late" | "done", key: string) => (
    <span
      key={key}
      aria-hidden
      data-diamond={kind}
      className="size-2.5 rotate-45 border"
      style={{ background: kind === "due" ? "var(--accent)" : kind === "late" ? "var(--urgency-now)" : "transparent", borderColor: kind === "late" ? "var(--urgency-now)" : kind === "due" ? "var(--accent)" : "var(--border-strong)" }}
    />
  );
  return (
    <ChartFrame
      testId={testId}
      title="Deadline load"
      description={`Due in the next ${load.days.length} days`}
      summary={deadlineSummary(load)}
      legend={LEGEND}
      empty={total === 0 ? "Add a deadline in Schedule and it lands on this ruler." : undefined}
      table={{
        columns: ["Day", "Due", "Late", "Done"],
        rows: [...(load.overdueEarlier ? [["Before today", 0, load.overdueEarlier, 0] as (string | number)[]] : []), ...load.days.map((d) => [dayLabel(d.day), d.due, d.overdue, d.done])],
      }}
    >
      <div className="flex flex-col gap-2">
        {load.overdueEarlier > 0 && (
          <p className="text-sm" style={{ color: "var(--urgency-now)" }}>
            <span data-figure="overdue-earlier" className="tabular font-medium">
              {load.overdueEarlier}
            </span>{" "}
            {load.overdueEarlier === 1 ? "deadline is" : "deadlines are"} already late
          </p>
        )}
        <ol className="grid" style={{ gridTemplateColumns: `repeat(${load.days.length}, minmax(0, 1fr))` }} aria-label="Deadlines by day">
          {load.days.map((d, i) => {
            const n = d.due + d.overdue + d.done;
            return (
              <li key={d.key} data-day={d.key} className="flex min-w-0 flex-col items-center gap-1.5 border-l border-border first:border-l-0" aria-label={`${dayLabel(d.day)}: ${n === 0 ? "nothing due" : `${d.due} due, ${d.overdue} late, ${d.done} done`}`}>
                <span className="flex min-h-12 flex-col-reverse items-center justify-start gap-1 pt-1">
                  {Array.from({ length: d.overdue }, (_, k) => diamond("late", `o${k}`))}
                  {Array.from({ length: d.due }, (_, k) => diamond("due", `d${k}`))}
                  {Array.from({ length: d.done }, (_, k) => diamond("done", `x${k}`))}
                </span>
                <span className={`type-annotation ${i === 0 ? "text-text" : "text-text-faint"}`}>{dayLabel(d.day, true)}</span>
                <span className="tabular text-[10px] text-text-faint">{new Date(d.day).getDate()}</span>
              </li>
            );
          })}
        </ol>
      </div>
    </ChartFrame>
  );
}
