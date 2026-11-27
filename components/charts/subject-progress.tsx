"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { chart } from "@/lib/motion";
import { ratio, type SubjectProgress } from "@/lib/analytics";
import { ChartFrame, ChartTooltip, useChartMotion, type LegendItem } from "./chart-frame";
import { pct } from "./format";

const LEGEND: LegendItem[] = [
  { label: "Revised", color: "var(--accent)" },
  { label: "In progress", color: "var(--urgency-near)" },
  { label: "Not started", color: "var(--surface-3)", hatch: true },
];

/** Reading revised, per subject: one horizontal bar each, split into revised, in progress and not started. */
export function SubjectProgressChart({ subjects, hrefFor, testId = "subject-progress" }: { subjects: SubjectProgress[]; /** where a subject's bar (and its name in the table) goes */ hrefFor?: (subjectId: string) => string; testId?: string }) {
  const animate = useChartMotion();
  const router = useRouter();
  const withPdfs = subjects.filter((s) => s.tally.total > 0);
  const data = withPdfs.map((s) => ({ id: s.subjectId, name: s.name, revised: s.tally.revised, inProgress: s.tally.inProgress, notStarted: s.tally.total - s.tally.revised - s.tally.inProgress, total: s.tally.total }));
  // a bar opens its subject (the table's names are links too: the keyboard and screen-reader way)
  const go = hrefFor ? { cursor: "pointer", onClick: (d: { payload?: { id?: string } }) => d.payload?.id && router.push(hrefFor(d.payload.id)) } : {};
  return (
    <ChartFrame
      testId={testId}
      title="Subject progress"
      description="PDFs revised in each subject"
      legend={LEGEND}
      empty={withPdfs.length === 0 ? "Add lecture PDFs to a subject and mark them revised, and each subject's progress appears here." : undefined}
      table={{
        columns: ["Subject", "Revised", "In progress", "Not started", "Total", "Share revised"],
        rows: withPdfs.map((s) => [hrefFor ? <Link key={s.subjectId} href={hrefFor(s.subjectId)} className="underline-offset-4 hover:underline">{s.name}</Link> : s.name, s.tally.revised, s.tally.inProgress, s.tally.total - s.tally.revised - s.tally.inProgress, s.tally.total, pct(ratio(s.tally) ?? 0)]),
      }}
    >
      <div style={{ height: Math.max(140, data.length * 40 + 40) }} role="img" aria-label="Stacked bars of revised, in progress and not started PDFs for each subject. A table version is available.">
        <ResponsiveContainer width="100%" height="100%" minWidth={0}>
          <BarChart data={data} layout="vertical" margin={{ top: 4, right: 12, bottom: 4, left: 0 }} barCategoryGap="28%">
            <CartesianGrid horizontal={false} stroke="var(--border)" />
            <XAxis type="number" allowDecimals={false} tick={{ fill: "var(--text-muted)", fontSize: 11 }} stroke="var(--border-strong)" />
            <YAxis type="category" dataKey="name" width={112} tick={{ fill: "var(--text)", fontSize: 12 }} stroke="var(--border-strong)" />
            <Tooltip cursor={{ fill: "var(--surface-2)", opacity: 0.5 }} content={<ChartTooltip />} />
            <Bar dataKey="revised" name="Revised" stackId="a" fill="var(--accent)" isAnimationActive={animate} animationDuration={chart.enterMs} {...go} />
            <Bar dataKey="inProgress" name="In progress" stackId="a" fill="var(--urgency-near)" isAnimationActive={animate} animationDuration={chart.enterMs} {...go} />
            <Bar dataKey="notStarted" name="Not started" stackId="a" fill="var(--surface-3)" stroke="var(--border-strong)" isAnimationActive={animate} animationDuration={chart.enterMs} {...go} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </ChartFrame>
  );
}
