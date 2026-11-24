"use client";

import { useState } from "react";
import { Bar, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Segmented } from "@/components/ds/segmented";
import type { DayActivity, DayFocus } from "@/lib/analytics";
import { chart } from "@/lib/motion";
import { ChartFrame, ChartTooltip, useChartMotion, type LegendItem } from "./chart-frame";
import { dayLabel, minutesLabel } from "./format";

const LEGEND: LegendItem[] = [
  { label: "Minutes read", color: "var(--accent)" },
  { label: "Focus blocks completed", color: "var(--text)" },
];

type Range = "7 days" | "28 days";

/**
 * Minutes read per day, with a dot on the days that had completed focus blocks. The `7 days` and
 * `28 days` views are windows onto the same two series (the 28-day series is the one passed in).
 */
export function WeeklyActivityChart({ activity, focus, testId = "weekly-activity" }: { activity: DayActivity[]; focus: DayFocus[]; testId?: string }) {
  const animate = useChartMotion();
  const [range, setRange] = useState<Range>("7 days");
  const n = range === "7 days" ? 7 : 28;
  const days = activity.slice(-n);
  const blocks = new Map(focus.map((f) => [f.key, f.blocks]));
  const empty = activity.every((d) => d.minutes === 0);
  const top = Math.max(30, ...days.map((d) => d.minutes));
  const data = days.map((d) => ({ key: d.key, label: dayLabel(d.day, n > 7), full: dayLabel(d.day), minutes: Math.round(d.minutes), blocks: blocks.get(d.key) ?? 0, dot: (blocks.get(d.key) ?? 0) > 0 ? top * 1.08 : null }));
  return (
    <ChartFrame
      testId={testId}
      title="Weekly activity"
      description="Reading time in Study, day by day"
      legend={LEGEND}
      empty={empty ? "Read a PDF in Study and your reading time appears here." : undefined}
      table={{ columns: ["Day", "Minutes read", "Focus blocks"], rows: data.map((d) => [d.full, d.minutes, d.blocks]) }}
    >
      <div className="flex flex-col gap-3">
        <Segmented label="Range" options={["7 days", "28 days"] as const} value={range} onChange={setRange} size="sm" />
        <div className="h-52" role="img" aria-label={`Bars of minutes read per day over the last ${n} days, with a dot on days with completed focus blocks. A table version is available.`}>
          <ResponsiveContainer width="100%" height="100%" minWidth={0}>
            <ComposedChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -12 }}>
              <CartesianGrid vertical={false} stroke="var(--border)" />
              <XAxis dataKey="label" tick={{ fill: "var(--text-muted)", fontSize: 11 }} stroke="var(--border-strong)" interval={n > 7 ? 3 : 0} />
              <YAxis allowDecimals={false} tick={{ fill: "var(--text-muted)", fontSize: 11 }} stroke="var(--border-strong)" width={40} domain={[0, Math.ceil(top * 1.15)]} />
              <Tooltip
                cursor={{ fill: "var(--surface-2)", opacity: 0.5 }}
                content={({ active, payload }) => {
                  const p = payload?.[0]?.payload as (typeof data)[number] | undefined;
                  return active && p ? <ChartTooltip active payload={[{ name: "Read", value: minutesLabel(p.minutes), color: "var(--accent)" }, { name: "Focus blocks", value: p.blocks, color: "var(--text)" }]} label={p.full} /> : null;
                }}
              />
              <Bar dataKey="minutes" name="Minutes read" fill="var(--accent)" radius={[3, 3, 0, 0]} isAnimationActive={animate} animationDuration={chart.enterMs} />
              <Line dataKey="dot" name="Focus blocks" stroke="none" dot={{ r: 3.5, fill: "var(--text)", stroke: "var(--surface-1)", strokeWidth: 1.5 }} activeDot={false} isAnimationActive={false} connectNulls={false} legendType="none" />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </div>
    </ChartFrame>
  );
}
