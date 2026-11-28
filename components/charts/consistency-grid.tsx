"use client";

import { ACTIVE_MINUTES, type Consistency } from "@/lib/analytics";
import { ChartFrame, type LegendItem } from "./chart-frame";
import { dayLabel, minutesLabel } from "./format";
import { consistencySummary } from "@/lib/analytics/summary";

const LEGEND: LegendItem[] = [
  { label: `Studied (${ACTIVE_MINUTES}+ min)`, color: "var(--accent)" },
  { label: "Some reading", color: "color-mix(in oklab, var(--accent) 35%, var(--surface-2))" },
  { label: "No study", color: "var(--surface-3)", hatch: true },
];

const CELL = 16;
const GAP = 3;

/** A calendar heat grid of the last N weeks (Monday-first columns) with the streak figures beside it. */
export function ConsistencyGrid({ data, testId = "consistency" }: { data: Consistency; testId?: string }) {
  const all = data.grid.flat();
  const empty = all.every((d) => d.minutes === 0);
  const w = data.grid.length * (CELL + GAP);
  const h = 7 * (CELL + GAP);
  return (
    <ChartFrame
      testId={testId}
      title="Consistency"
      description={`The last ${data.grid.length} weeks: a day counts from ${ACTIVE_MINUTES} minutes of reading`}
      summary={consistencySummary(data)}
      legend={LEGEND}
      empty={empty ? "Read a PDF in Study and each day you study fills in here." : undefined}
      table={{
        columns: ["Measure", "Value"],
        rows: [
          ["Days studied", data.activeDays],
          ["Current streak", data.currentStreak],
          ["Longest streak", data.longestStreak],
        ],
      }}
    >
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:gap-6">
        <svg viewBox={`0 0 ${w} ${h}`} className="min-w-0 max-w-full flex-1" style={{ maxWidth: w * 1.6 }} role="img" aria-label={`Heat grid of the last ${data.grid.length} weeks: ${data.activeDays} days studied`}>
          <defs>
            {/* --hatch is a CSS gradient, which an SVG fill cannot use: the same diagonal rule, as a pattern */}
            <pattern id="cg-hatch" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <line x1="0" y1="0" x2="0" y2="5" stroke="var(--remaining)" strokeWidth="1" />
            </pattern>
          </defs>
          {data.grid.map((col, ci) =>
            col.map((d, ri) => (
              <rect
                key={d.key}
                data-day={d.key}
                data-minutes={Math.round(d.minutes)}
                data-active={d.active ? "" : undefined}
                x={ci * (CELL + GAP)}
                y={ri * (CELL + GAP)}
                width={CELL}
                height={CELL}
                rx={3.5}
                fill={d.future ? "transparent" : d.active ? "var(--accent)" : d.minutes > 0 ? "color-mix(in oklab, var(--accent) 35%, var(--surface-2))" : "url(#cg-hatch)"}
                stroke={d.future ? "var(--border)" : "var(--border-strong)"}
                strokeWidth={0.75}
                strokeDasharray={d.future ? "2 2" : undefined}
              >
                <title>{d.future ? `${dayLabel(d.day)}: not yet` : `${dayLabel(d.day)}: ${d.minutes ? minutesLabel(d.minutes) : "no study"}`}</title>
              </rect>
            )),
          )}
        </svg>
        <dl className="grid shrink-0 grid-cols-3 gap-x-5 gap-y-1 sm:grid-cols-1">
          {(
            [
              ["Days studied", data.activeDays],
              ["Current streak", data.currentStreak],
              ["Longest streak", data.longestStreak],
            ] as const
          ).map(([k, v]) => (
            <div key={k}>
              <dt className="type-annotation text-text-muted">{k.toUpperCase()}</dt>
              <dd data-figure={k} className="type-figure text-3xl">
                {v}
              </dd>
            </div>
          ))}
        </dl>
      </div>
    </ChartFrame>
  );
}
