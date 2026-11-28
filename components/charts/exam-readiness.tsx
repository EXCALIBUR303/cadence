"use client";

import { format } from "date-fns";
import { ProgressRule } from "@/components/ds/progress-rule";
import type { ExamReadiness } from "@/lib/analytics";
import { ChartFrame } from "./chart-frame";
import { pct } from "./format";
import { examReadinessSummary } from "@/lib/analytics/summary";

/** Per upcoming exam: days left and how much of its syllabus is revised, as a rule cut into the exam's units. */
export function ExamReadinessChart({ exams, testId = "exam-readiness" }: { exams: ExamReadiness[]; testId?: string }) {
  return (
    <ChartFrame
      testId={testId}
      title="Exam readiness"
      description="How much of each exam's syllabus is revised"
      summary={examReadinessSummary(exams)}
      empty={exams.length === 0 ? "Add an exam in Schedule, choose its units, and its readiness appears here." : undefined}
      table={{
        columns: ["Exam", "Date", "Days left", "Revised", "Total", "Readiness"],
        rows: exams.map((e) => [e.title, format(e.startsAt, "EEE d MMM"), e.daysLeft, e.tally.revised, e.tally.total, e.coverage === null ? "No PDFs yet" : pct(e.coverage)]),
      }}
    >
      <ul className="flex flex-col gap-4">
        {exams.map((e) => (
          <li key={e.examId} data-exam={e.examId} className="flex flex-col gap-1.5">
            <div className="flex items-baseline justify-between gap-3">
              <span className="min-w-0 truncate text-sm font-medium">{e.title}</span>
              <span className="tabular shrink-0 text-sm text-text-muted">
                <span data-figure="days-left" className="text-text">
                  {e.daysLeft}
                </span>{" "}
                {e.daysLeft === 1 ? "day" : "days"} · {format(e.startsAt, "EEE d MMM")}
              </span>
            </div>
            {e.tally.total === 0 ? (
              <p className="text-xs text-text-muted">No PDFs in this syllabus yet.</p>
            ) : (
              <>
                <ProgressRule value={e.coverage ?? 0} ticks={e.units.length > 1 ? e.units.length : undefined} label={`${e.title} revised`} />
                <p className="tabular text-xs text-text-muted">
                  <span data-figure="revised">{e.tally.revised}</span> of <span data-figure="total">{e.tally.total}</span> PDFs revised ({pct(e.coverage ?? 0)})
                </p>
              </>
            )}
          </li>
        ))}
      </ul>
    </ChartFrame>
  );
}
