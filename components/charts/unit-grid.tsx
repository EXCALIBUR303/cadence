"use client";

import { motion } from "motion/react";
import { ratio, type SubjectProgress } from "@/lib/analytics";
import { chart } from "@/lib/motion";
import { ChartFrame, useChartMotion, type LegendItem } from "./chart-frame";
import { unitSummary } from "@/lib/analytics/summary";

const LEGEND: LegendItem[] = [
  { label: "Unit revised", color: "var(--accent)" },
  { label: "Partly revised", color: "color-mix(in oklab, var(--accent) 45%, var(--surface-2))" },
  { label: "Not started", color: "var(--surface-3)", hatch: true },
];

/** One cell per unit, a row per subject, filled by how much of the unit is revised: small multiples. */
export function UnitGrid({ subjects, testId = "unit-grid" }: { subjects: SubjectProgress[]; testId?: string }) {
  const animate = useChartMotion();
  const rows = subjects.filter((s) => s.units.length > 0);
  return (
    <ChartFrame
      testId={testId}
      title="Units"
      description="Each cell is a unit, filled by how much of it is revised"
      summary={unitSummary(subjects)}
      legend={LEGEND}
      empty={rows.length === 0 ? "Group a subject's PDFs into units and each unit shows up here." : undefined}
      table={{
        columns: ["Subject", "Unit", "Revised", "Total"],
        rows: rows.flatMap((s) => s.units.map((u) => [s.name, u.name, u.tally.revised, u.tally.total])),
      }}
    >
      <ul className="flex flex-col gap-2">
        {rows.map((s, r) => (
          <li key={s.subjectId} className="flex items-center gap-3">
            <span className="w-36 shrink-0 truncate text-sm" title={s.name}>
              {s.name}
            </span>
            <ul className="flex flex-wrap gap-1" aria-label={`${s.name} units`}>
              {s.units.map((u, i) => {
                const v = ratio(u.tally);
                const label = `${u.name}: ${u.tally.total === 0 ? "no PDFs yet" : `${u.tally.revised} of ${u.tally.total} revised`}`;
                return (
                  <motion.li
                    key={u.groupId}
                    className="size-6"
                    initial={animate ? { opacity: 0, scale: 0.85 } : false}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={{ delay: animate ? Math.min(8, r * 4 + i) * (chart.staggerMs / 1000) : 0, duration: 0.25 }}
                  >
                    {/* the cell is an image with its own label, inside a real list item */}
                    <span role="img" aria-label={label} title={label} data-unit-cell data-ratio={v === null ? "" : v} className="relative block size-full overflow-hidden rounded-[5px] border border-border-strong" style={{ background: "var(--hatch)" }}>
                      {v !== null && v > 0 && <span aria-hidden className="absolute inset-x-0 bottom-0" style={{ height: `${v * 100}%`, background: v === 1 ? "var(--accent)" : "color-mix(in oklab, var(--accent) 55%, var(--surface-2))" }} />}
                    </span>
                  </motion.li>
                );
              })}
            </ul>
          </li>
        ))}
      </ul>
    </ChartFrame>
  );
}
