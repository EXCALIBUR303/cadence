"use client";

import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { format } from "date-fns";
import { useState } from "react";
import { RollingNumber } from "@/components/motion/rolling-number";
import { ArrowIcon } from "@/components/shell/icons";
import { URGENCY_COLOR } from "@/lib/schedule/urgency";
import type { RailExam } from "@/lib/today/model";
import { useTransition } from "@/lib/use-transition";
import { CoverageBar } from "./coverage-bar";
import { Linked } from "./linked";
import { ExamCountdown } from "./exam-countdown";

/** ≤7 days but not the season hero: a full card with its coverage bar. */
function ExamCard({ exam, now }: { exam: RailExam; now: number }) {
  const c = exam.coverage;
  return (
    <Linked subjectId={exam.subjectId} color={exam.color} source="ledger" className="-mx-3 rounded-card">
    <Link
      href="/subjects"
      className="flex flex-col gap-3 rounded-card px-3 py-3 transition-colors hover:bg-surface-2 pointer-coarse:min-h-11"
    >
      <div className="flex items-center justify-between gap-3">
        <span className="flex min-w-0 items-center gap-2 text-sm font-medium">
          <span className="size-2 shrink-0 rounded-pill" style={{ background: exam.color }} aria-hidden />
          <span className="truncate">{exam.subject}</span>
        </span>
        <span style={{ color: URGENCY_COLOR[exam.urgency] }}>
          <ExamCountdown at={exam.at} now={now} size="sm" />
        </span>
      </div>
      <CoverageBar revised={c.revised} total={c.total} color={exam.color} />
      <p className="text-xs text-text-muted">
        {format(exam.at, "EEE d MMM · HH:mm")} · {c.total === 0 ? "No materials yet" : `${c.revised}/${c.total} revised`}
      </p>
    </Link>
    </Linked>
  );
}

/** 8–30 days: one quiet line. */
function ExamRow({ exam, now }: { exam: RailExam; now: number }) {
  return (
    <Linked subjectId={exam.subjectId} color={exam.color} source="ledger" className="rounded-card">
    <Link
      href="/subjects"
      className="flex items-center justify-between gap-3 rounded-card px-3 py-2.5 text-sm transition-colors hover:bg-surface-2 pointer-coarse:min-h-11"
    >
      <span className="flex min-w-0 items-center gap-2.5">
        <span className="size-2 shrink-0 rounded-pill" style={{ background: exam.color }} aria-hidden />
        <span className="truncate">{exam.subject}</span>
      </span>
      <span className="shrink-0 text-text-muted">
        <ExamCountdown at={exam.at} now={now} size="sm" />
      </span>
    </Link>
    </Linked>
  );
}

/**
 * The Exam Rail. Cards scale with proximity (blueprint §C): ≤7 days a card with its
 * coverage bar, 8–30 days a single row, beyond 30 days folded under "Later".
 * `exams` must already exclude the exam shown as the season banner.
 */
export function ExamRail({ exams, now, hasAny }: { exams: RailExam[]; now: number; hasAny: boolean }) {
  const [later, setLater] = useState(false);
  const spring = useTransition("smooth");
  const large = exams.filter((e) => e.size === "large");
  const compact = exams.filter((e) => e.size === "compact");
  const far = exams.filter((e) => e.size === "collapsed");

  return (
    <section className="flex flex-col gap-3" aria-labelledby="exam-rail-heading">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="exam-rail-heading" className="font-mono text-xs uppercase tracking-widest text-text-faint">
          Exams{" "}
          <span className="tabular text-text-muted">
            · <RollingNumber value={exams.length} />
          </span>
        </h2>
        <Link href="/schedule" className="relative text-xs text-text-faint transition-colors hover:text-text pointer-coarse:inline-flex pointer-coarse:min-h-11 pointer-coarse:items-center">
          View all →
        </Link>
      </div>

      {exams.length === 0 ? (
        hasAny ? (
          <p className="rounded-card px-3 py-2 text-sm text-text-muted">No other exams scheduled.</p>
        ) : (
          <Link
            href="/schedule"
            className="flex min-h-28 flex-col items-center justify-center gap-1 rounded-card border border-dashed border-border-strong p-4 text-center transition-colors hover:bg-surface-1"
          >
            <span className="text-sm">No exams yet</span>
            <span className="inline-flex items-center gap-1.5 text-xs text-text-faint">
              Add one in Schedule <ArrowIcon width={13} height={13} />
            </span>
          </Link>
        )
      ) : (
        <div className="flex flex-col gap-2">
          {large.map((e) => (
            <ExamCard key={e.id} exam={e} now={now} />
          ))}
          {compact.length > 0 && (
            <div className="flex flex-col">
              {compact.map((e) => (
                <ExamRow key={e.id} exam={e} now={now} />
              ))}
            </div>
          )}
          {far.length > 0 && (
            <div className="flex flex-col">
              <button
                type="button"
                onClick={() => setLater((v) => !v)}
                aria-expanded={later}
                className="flex items-center justify-between rounded-card px-3 py-2 text-left text-sm text-text-muted transition-colors hover:bg-surface-1 hover:text-text pointer-coarse:min-h-11"
              >
                <span>Later · {far.length}</span>
                <motion.span animate={{ rotate: later ? 90 : 0 }} transition={spring} className="inline-flex">
                  <ArrowIcon width={14} height={14} />
                </motion.span>
              </button>
              <AnimatePresence initial={false}>
                {later && (
                  <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0, transition: { duration: 0.12 } }}
                    transition={spring}
                  >
                    {far.map((e) => (
                      <ExamRow key={e.id} exam={e} now={now} />
                    ))}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
