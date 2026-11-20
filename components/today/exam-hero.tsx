"use client";

import Link from "next/link";
import { format } from "date-fns";
import { BorderBeam } from "@/components/motion/border-beam";
import { studyHref } from "@/lib/routes";
import type { RailExam } from "@/lib/today/model";
import { CoverageBar } from "./coverage-bar";
import { ExamCountdown } from "./exam-countdown";

/**
 * The exam-season banner (nearest exam, ≤7 days). It is the one place the border beam
 * lives — one attention effect per screen.
 */
export function ExamHero({ exam, now }: { exam: RailExam; now: number }) {
  const { coverage: c } = exam;

  const action = exam.next ? (
    <Link
      href={studyHref(exam.next.subjectId, exam.next.id)}
      className="inline-flex max-w-full items-center justify-center rounded-pill bg-accent px-5 py-2.5 text-sm font-medium text-accent-fg transition-transform active:scale-[0.97]"
    >
      <span className="truncate">Revise next: {exam.next.title.replace(/\.pdf$/i, "")}</span>
    </Link>
  ) : c.total === 0 ? (
    <Link
      href="/subjects"
      className="inline-flex items-center justify-center rounded-pill border border-border-strong px-5 py-2.5 text-sm text-text-muted transition-colors hover:bg-surface-2 hover:text-text"
    >
      Add materials for this exam
    </Link>
  ) : (
    <span className="text-sm text-text-muted">Everything revised. Nice.</span>
  );

  const card = (
    <div
      className="flex flex-col gap-5 border border-border bg-surface-1 p-5 sm:flex-row sm:items-center sm:gap-8 sm:p-6"
      style={{ borderRadius: "var(--radius-card)" }}
    >
      <div className="sm:min-w-56">
        <div className="flex items-center gap-2">
          <span className="font-mono text-xs uppercase tracking-widest text-text-faint">Next exam</span>
          <span
            className="rounded-pill px-2.5 py-0.5 text-xs"
            style={{ background: "color-mix(in oklab, var(--urgency-near) 18%, transparent)", color: "var(--urgency-near)" }}
          >
            this week
          </span>
        </div>
        <p className="mt-2 flex items-center gap-2 text-lg">
          <span className="size-2.5 rounded-pill" style={{ background: exam.color }} aria-hidden />
          {exam.subject}
        </p>
        <p className="mt-1 text-sm text-text-muted">{format(exam.at, "EEE d MMM · HH:mm")}</p>
      </div>

      <div className="sm:min-w-44">
        <ExamCountdown at={exam.at} now={now} size="lg" />
      </div>

      <div className="flex min-w-0 flex-1 flex-col gap-4">
        <div className="flex flex-col gap-2">
          <CoverageBar revised={c.revised} total={c.total} color={exam.color} />
          <p className="text-xs text-text-muted">
            {c.total === 0 ? "No materials yet" : `${c.revised} of ${c.total} ${c.total === 1 ? "unit" : "units"} revised`}
          </p>
        </div>
        {action}
      </div>
    </div>
  );

  return <BorderBeam>{card}</BorderBeam>;
}
