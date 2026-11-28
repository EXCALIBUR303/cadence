"use client";

import { motion } from "motion/react";
import { ratio, type SemesterProgress, type Tally } from "@/lib/analytics";
import { tweens } from "@/lib/motion";
import { ChartFrame, useChartMotion, type LegendItem } from "./chart-frame";
import { pct } from "./format";
import { semesterSummary } from "@/lib/analytics/summary";

const R_OUT = 84;
const R_IN = 62;
const C = (r: number) => 2 * Math.PI * r;

/**
 * Two rings: the outer is how much of the semester's time has gone, the inner is how much of the
 * reading is revised. Side by side they say whether you are ahead of the calendar or behind it.
 * Plain SVG; each ring draws once (700 ms), or is simply there with reduced motion.
 */
export function SemesterRing({ time, revision, testId = "semester-ring" }: { time: SemesterProgress; revision: Tally; testId?: string }) {
  const animate = useChartMotion();
  const rev = ratio(revision);
  const legend: LegendItem[] = [
    { label: "Semester elapsed", color: "var(--accent)" },
    { label: "Reading revised", color: "var(--subject-3)" },
  ];
  const ring = (r: number, v: number, color: string) => (
    <>
      <circle cx={100} cy={100} r={r} fill="none" stroke="var(--border-strong)" strokeWidth={9} opacity={0.5} />
      <motion.circle
        cx={100}
        cy={100}
        r={r}
        fill="none"
        stroke={color}
        strokeWidth={9}
        strokeLinecap="round"
        strokeDasharray={C(r)}
        transform="rotate(-90 100 100)"
        initial={animate ? { strokeDashoffset: C(r) } : false}
        animate={{ strokeDashoffset: C(r) * (1 - v) }}
        transition={tweens.ink}
      />
    </>
  );
  return (
    <ChartFrame
      testId={testId}
      title="Semester"
      description="Time against revision"
      summary={semesterSummary(time, revision)}
      legend={legend}
      table={{
        columns: ["Measure", "Value"],
        rows: [
          ["Semester elapsed", pct(time.elapsed)],
          ["Week", `${time.week} of ${time.weeks}`],
          ["Days left", time.daysLeft],
          ["Reading revised", rev === null ? "No PDFs yet" : `${revision.revised} of ${revision.total} (${pct(rev)})`],
        ],
      }}
    >
      <figure className="flex items-center gap-5" aria-label={`Semester ${pct(time.elapsed)} elapsed${rev === null ? "" : `, reading ${pct(rev)} revised`}`}>
        <svg viewBox="0 0 200 200" className="size-40 shrink-0 sm:size-44" role="img" aria-hidden>
          {ring(R_OUT, time.elapsed, "var(--accent)")}
          {rev !== null && ring(R_IN, rev, "var(--subject-3)")}
          <text x={100} y={96} textAnchor="middle" className="type-figure" style={{ fontSize: 30, fill: "var(--text)" }}>
            {pct(time.elapsed)}
          </text>
          <text x={100} y={116} textAnchor="middle" className="type-annotation" style={{ fill: "var(--text-muted)" }}>
            WEEK {time.week} OF {time.weeks}
          </text>
        </svg>
        <figcaption className="flex min-w-0 flex-col gap-1 text-sm">
          <span>
            <span className="tabular text-lg font-medium">{time.daysLeft}</span> <span className="text-text-muted">days left</span>
          </span>
          <span className="text-text-muted">
            {rev === null ? "Add PDFs and mark them revised to see the inner ring." : (
              <>
                <span className="tabular text-text">{revision.revised}</span> of <span className="tabular text-text">{revision.total}</span> PDFs revised
              </>
            )}
          </span>
        </figcaption>
      </figure>
    </ChartFrame>
  );
}
