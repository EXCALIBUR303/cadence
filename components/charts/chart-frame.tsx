"use client";

import { motion } from "motion/react";
import { useId, useState, type ReactNode } from "react";
import { EmptyState } from "@/components/ds/empty-state";
import { Surface } from "@/components/ds/surface";
import { cx } from "@/lib/cx";
import { chart } from "@/lib/motion";
import { useMotionAllowed } from "@/lib/use-motion-allowed";

/** The same numbers as the chart, as a table: for screen readers, for exact values, and as the tested form of every chart. */
export type ChartTable = { columns: string[]; rows: (string | number | ReactNode)[][] };

/** What a chart's legend shows: a swatch (a colour or a hatch) and a word, so colour is never the only signal. */
export type LegendItem = { label: string; color: string; hatch?: boolean };

/**
 * The frame every chart sits in (docs/v3/ARCHITECTURE.md §4): a title, an optional line saying
 * what it measures, a legend, a "Show as table" switch, and an empty state that says what will
 * fill the chart (never zeros pretending to be data). `empty` is that sentence; pass it when
 * there is no data and the chart is not drawn at all.
 */
export function ChartFrame({
  title,
  description,
  legend,
  table,
  summary,
  empty,
  emptyTitle = "Nothing to show yet",
  className,
  testId,
  children,
}: {
  title: string;
  description?: string;
  legend?: LegendItem[];
  table: ChartTable;
  /** the chart's answer in one sentence, from `lib/analytics/summary` (§7); shown under the description and read as the chart's description */
  summary?: string;
  /** when set, the chart is replaced by an empty state with this sentence */
  empty?: string;
  emptyTitle?: string;
  className?: string;
  testId?: string;
  children: ReactNode;
}) {
  const id = useId();
  const animate = useMotionAllowed();
  const [asTable, setAsTable] = useState(false);
  return (
    <Surface as="section" level={2} radius="panel" aria-labelledby={`${id}-t`} aria-describedby={summary && !empty ? `${id}-s` : undefined} data-chart={testId} className={cx("flex min-w-0 flex-col gap-3 p-4 sm:p-5", className)}>
      <header className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div className="min-w-0">
          <h3 id={`${id}-t`} className="type-label">
            {title}
          </h3>
          {description && <p className="mt-1 text-sm text-text-muted">{description}</p>}
        </div>
        {!empty && (
          <button
            type="button"
            aria-pressed={asTable}
            onClick={() => setAsTable((v) => !v)}
            className="rounded-pill border border-border px-3 py-1 text-xs text-text-muted transition-colors hover:bg-surface-2 hover:text-text pointer-coarse:min-h-11"
          >
            {asTable ? "Show as chart" : "Show as table"}
          </button>
        )}
      </header>
      {/* below the header, not in it: a long sentence must not push the table switch off its corner */}
      {summary && !empty && (
        <p id={`${id}-s`} data-chart-summary className="-mt-1 max-w-prose text-sm text-text">
          {summary}
        </p>
      )}
      {empty ? (
        <EmptyState title={emptyTitle} className="py-8">
          {empty}
        </EmptyState>
      ) : asTable ? (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[16rem] text-left text-sm" data-chart-table>
            <caption className="sr-only">{title}</caption>
            <thead>
              <tr className="border-b border-border text-text-muted">
                {table.columns.map((c) => (
                  <th key={c} scope="col" className="px-2 py-1.5 font-medium">
                    {c}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {table.rows.map((r, i) => (
                <tr key={i} className="border-b border-border/60 last:border-0">
                  {r.map((cell, j) => (
                    <td key={j} className={cx("tabular px-2 py-1.5", j === 0 && "font-sans font-medium")}>
                      {cell}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <>
          {/* The plot arrives by opacity and a small rise (compositor only). Recharts' own bar growth
              animates each bar's size and path, which is layout and paint on every frame (MotionScore
              D), so it is switched off in every chart: `isAnimationActive={false}`. */}
          <motion.div
            initial={animate ? { opacity: 0, y: 8 } : false}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: chart.enterMs / 1000, ease: [0.22, 1, 0.36, 1] }}
          >
            {children}
          </motion.div>
          {legend && legend.length > 0 && (
            <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-text-muted" aria-label="Legend">
              {legend.map((l) => (
                <li key={l.label} className="inline-flex items-center gap-1.5">
                  <span aria-hidden className="size-2.5 rounded-[3px] border border-border-strong" style={{ background: l.hatch ? "var(--hatch)" : l.color }} />
                  {l.label}
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </Surface>
  );
}

/** The tooltip every Recharts chart uses: level 4, the same type as the rest of the app. */
export function ChartTooltip({ active, payload, label, format }: { active?: boolean; payload?: Array<{ name?: string; value?: number | string; color?: string }>; label?: string | number; format?: (name: string, value: number | string) => string }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="surface-l4 rounded-card border border-border-strong px-3 py-2 text-xs text-text">
      <p className="font-medium">{label}</p>
      <ul className="mt-1 flex flex-col gap-0.5">
        {payload.map((p) => (
          <li key={String(p.name)} className="flex items-center gap-1.5 text-text-muted">
            <span aria-hidden className="size-2 rounded-pill" style={{ background: p.color }} />
            <span>
              {p.name}: <span className="tabular text-text">{format ? format(String(p.name), p.value ?? "") : p.value}</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Charts animate only when motion is allowed (Recharts' own animation is switched off otherwise). */
export function useChartMotion(): boolean {
  return useMotionAllowed();
}
