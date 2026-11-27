"use client";

import { differenceInCalendarDays, format } from "date-fns";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useState } from "react";
import { RevealText } from "@/components/motion/reveal-text";
import { RollingNumber } from "@/components/motion/rolling-number";
import { useMagnetic } from "@/components/motion/use-magnetic";
import { studyHref, subjectHref } from "@/lib/routes";
import type { RailExam } from "@/lib/today/model";
import { useMotionAllowed } from "@/lib/use-motion-allowed";
import { useTransition } from "@/lib/use-transition";
import { CoverageBar } from "./coverage-bar";
import { ExamCountdown } from "./exam-countdown";
import { Linked } from "./linked";
import { UnitTicks } from "./unit-ticks";

const MotionLink = motion.create(Link);

const cta =
  "inline-flex max-w-full items-center justify-center rounded-pill px-6 py-3 text-sm font-medium transition-[filter,transform] hover:brightness-105 active:scale-[0.97]";

/** "today" · "tomorrow" · "this week" · "in 9 days": how soon, in words. */
function chipFor(at: number, now: number): string {
  const days = differenceInCalendarDays(at, now);
  if (days <= 0) return "today";
  if (days === 1) return "tomorrow";
  if (days <= 7) return "this week";
  return `in ${days} days`;
}

/** The primary action, with a label that re-reveals when the next PDF to revise changes. */
function ReviseButton({ exam }: { exam: RailExam }) {
  const [ref, style] = useMagnetic<HTMLAnchorElement>();
  const c = exam.coverage;
  const label = exam.next ? `Revise next: ${exam.next.title.replace(/\.pdf$/i, "")}` : "";
  // the label animates when it *changes* (a PDF got revised elsewhere), never on first paint
  const [shown, setShown] = useState({ label, animate: false });
  if (shown.label !== label) setShown({ label, animate: true });

  if (exam.next) {
    return (
      <MotionLink
        ref={ref}
        style={{ ...style, background: "var(--accent-terracotta)", color: "var(--accent-fg)" }}
        href={studyHref(exam.next.subjectId, exam.next.id)}
        className={cta}
      >
        <span className="truncate">
          <RevealText key={shown.label} play={shown.animate} stagger={0.03}>
            {shown.label}
          </RevealText>
        </span>
      </MotionLink>
    );
  }
  if (c.total === 0) {
    return (
      <Link href={subjectHref(exam.subjectId)} className={`${cta} border border-border-strong text-text-muted hover:bg-surface-2 hover:text-text`}>
        Add materials for this exam
      </Link>
    );
  }
  return <span className="text-sm text-text-muted">Everything revised. Nice.</span>;
}

/**
 * The exam card (exam season: the nearest exam is ≤ 7 days away). Subject and date on the
 * left, the countdown in serif numerals, one tick per unit with the next PDF to revise on
 * the right. With several exams close together a stepper (‹ 1 of 3 ›, or ← →) moves between
 * them. No ambient animation: the card is still until something changes.
 */
export function ExamHero({
  exams,
  index,
  onIndexChange,
  now,
  enter = false,
}: {
  exams: RailExam[];
  index: number;
  onIndexChange: (i: number) => void;
  now: number;
  /** play the entrance: countdown digits roll up from 00, the unit ticks fill in */
  enter?: boolean;
}) {
  const allowed = useMotionAllowed();
  const settle = useTransition("settle");
  const [dir, setDir] = useState<1 | -1>(1);
  const n = exams.length;
  const exam = exams[Math.min(index, n - 1)];
  const c = exam.coverage;
  const step = (d: 1 | -1) => {
    setDir(d);
    onIndexChange((index + d + n) % n);
  };
  const imminent = exam.at - now <= 24 * 3_600_000;

  return (
    <section
      aria-label="Next exam"
      className="rounded-panel border border-border bg-surface-1 shadow-elev-2"
      onKeyDown={(e) => {
        if (n < 2 || e.altKey || e.metaKey || e.ctrlKey) return;
        if (e.key === "ArrowRight") step(1);
        else if (e.key === "ArrowLeft") step(-1);
      }}
    >
      <div className="flex items-center justify-between gap-3 px-5 pt-4 sm:px-6">
        <p className="flex items-center gap-2.5">
          <span className="font-mono text-[11.5px] uppercase tracking-[0.14em] text-text-faint">Next exam</span>
          <span
            className="rounded-pill px-2.5 py-0.5 text-xs"
            style={{ background: "color-mix(in oklab, var(--urgency-near) 16%, transparent)", color: "color-mix(in oklab, var(--urgency-near) 70%, var(--text))" }}
          >
            {chipFor(exam.at, now)}
          </span>
        </p>
        {n > 1 && (
          <div className="flex items-center gap-1 text-xs text-text-muted">
            <button type="button" aria-label="Previous exam" onClick={() => step(-1)} className="hit relative grid size-7 place-items-center rounded-pill transition-colors hover:bg-surface-2 hover:text-text">
              <span aria-hidden>‹</span>
            </button>
            <span className="tabular" aria-live="polite">
              {Math.min(index, n - 1) + 1} of {n}
            </span>
            <button type="button" aria-label="Next exam" onClick={() => step(1)} className="hit relative grid size-7 place-items-center rounded-pill transition-colors hover:bg-surface-2 hover:text-text">
              <span aria-hidden>›</span>
            </button>
          </div>
        )}
      </div>

      <Linked subjectId={exam.subjectId} color={exam.color} source="ledger" ring={false} className="px-5 pb-5 pt-2 sm:px-6 sm:pb-6">
        <AnimatePresence mode="popLayout" initial={false} custom={dir}>
          <motion.div
            key={exam.id}
            custom={dir}
            variants={{
              enter: (d: number) => ({ opacity: 0, x: allowed ? 12 * d : 0 }),
              center: { opacity: 1, x: 0 },
              exit: (d: number) => ({ opacity: 0, x: allowed ? -12 * d : 0 }),
            }}
            initial="enter"
            animate="center"
            exit="exit"
            transition={{ ...settle, opacity: { duration: 0.18 } }}
            className="grid items-center gap-x-10 gap-y-5 md:grid-cols-[minmax(0,15rem)_auto_minmax(0,1fr)]"
          >
            <div className="min-w-0">
              <p className="flex items-start gap-2.5 font-display text-[1.65rem] leading-[1.15]" style={{ fontWeight: 450 }}>
                <span className="mt-[0.55em] size-2.5 shrink-0 rounded-pill" style={{ background: exam.color }} aria-hidden />
                <span className="line-clamp-2 min-w-0 break-words">{exam.subject}</span>
              </p>
              <p className="mt-1 text-sm text-text-muted">{format(exam.at, "EEE d MMM · HH:mm")}</p>
            </div>

            <div style={imminent ? { color: "var(--urgency-now)" } : undefined}>
              <ExamCountdown at={exam.at} now={now} size="lg" enter={enter} />
            </div>

            <div className="flex min-w-0 flex-col gap-3">
              {exam.units.length > 0 ? <UnitTicks exam={exam} enter={enter} /> : <div className="py-2"><CoverageBar revised={c.revised} total={c.total} color={exam.color} /></div>}
              <p className="text-xs text-text-muted">
                {exam.units.length > 0 ? (
                  <>
                    <RollingNumber value={exam.units.filter((u) => u.total > 0 && u.revised === u.total).length} /> of <RollingNumber value={exam.units.length} />{" "}
                    {exam.units.length === 1 ? "unit" : "units"} revised
                  </>
                ) : c.total === 0 ? (
                  "No materials yet"
                ) : (
                  `${c.revised} of ${c.total} ${c.total === 1 ? "unit" : "units"} revised`
                )}
              </p>
              <div>
                <ReviseButton exam={exam} />
              </div>
            </div>
          </motion.div>
        </AnimatePresence>
      </Linked>
    </section>
  );
}
