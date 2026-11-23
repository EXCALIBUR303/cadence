"use client";

import { differenceInCalendarDays, format } from "date-fns";
import { motion, useInView } from "motion/react";
import { useRef } from "react";
import { RollingNumber } from "@/components/motion/rolling-number";
import { useNow } from "@/lib/clock";
import { entranceDelay, tweens } from "@/lib/motion";
import { useMotionAllowed } from "@/lib/use-motion-allowed";
import { demoExams, type DemoExam } from "@/lib/welcome/demo";
import { Eyebrow } from "./parts";

/** How far above the real count each countdown starts, so it visibly rolls down to it. */
const ROLL_FROM = 30;

/**
 * "Your exams." Each card's countdown rolls down to its real number of days as the card scrolls
 * in (RollingNumber's transform-only digit drums: 12–26 days rolling from 30 more, always two digits),
 * and its unit ticks fill. Once, on arrival.
 * Reduced motion: the final numbers, ticks already filled.
 */
export function ExamsSection() {
  const now = useNow();
  return (
    <section aria-labelledby="exams-title" className="mx-auto flex w-full max-w-[1180px] flex-col gap-12 px-5 py-28 sm:px-8 md:py-36">
      <div className="flex max-w-xl flex-col gap-4">
        <Eyebrow>02 · Exams</Eyebrow>
        <h2 id="exams-title" className="font-display text-[clamp(2.4rem,5vw,3.75rem)] leading-[1.02] tracking-[-0.02em]" style={{ fontWeight: 420 }}>
          Your exams.
        </h2>
        <p className="text-lg text-text-muted">
          Every exam counts down in days. Its units fill in as you revise them, and the nearest one sits on the clock.
        </p>
      </div>
      <ul className="grid gap-4 md:grid-cols-3" aria-label="Sample exams">
        {now ? demoExams(now).map((e, i) => <ExamCard key={e.id} exam={e} now={now} index={i} />) : [0, 1, 2].map((i) => <li key={i} className="h-[17.5rem] rounded-panel border border-border bg-surface-1" />)}
      </ul>
    </section>
  );
}

function ExamCard({ exam, now, index }: { exam: DemoExam; now: number; index: number }) {
  const ref = useRef<HTMLLIElement>(null);
  const seen = useInView(ref, { once: true, amount: 0.6 });
  const allowed = useMotionAllowed();
  const days = differenceInCalendarDays(exam.at, now);
  const shown = !allowed || seen ? days : days + ROLL_FROM;
  const fill = !allowed || seen;
  return (
    <li ref={ref} className="flex h-[17.5rem] flex-col justify-between rounded-panel border border-border bg-surface-1 p-6 shadow-elev-2">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="flex items-center gap-2 text-sm text-text-muted">
            <span aria-hidden className="size-2 shrink-0 rounded-pill" style={{ background: exam.subject.color }} />
            <span className="truncate">{exam.subject.name}</span>
          </p>
          <p className="mt-1 text-xs text-text-faint">{format(exam.at, "EEE d MMM · HH:mm")}</p>
        </div>
        <Eyebrow>Sample</Eyebrow>
      </div>

      <p className="flex items-baseline gap-2 font-display leading-none">
        <span className="sr-only">{days} days to go</span>
        <span className="text-[4.5rem]" style={{ fontWeight: 400 }} aria-hidden>
          <RollingNumber value={shown} mono={false} fixedWidth />
        </span>
        <span className="text-lg text-text-muted" aria-hidden>
          days
        </span>
      </p>

      <div className="flex flex-col gap-2">
        <div className="flex gap-1.5" aria-hidden>
          {Array.from({ length: exam.units }, (_, u) => (
            <span key={u} className="relative h-1.5 flex-1 overflow-hidden rounded-pill bg-border">
              {u < exam.revised && (
                <motion.span
                  className="absolute inset-0 origin-left rounded-pill"
                  style={{ background: exam.subject.color }}
                  initial={allowed ? { scaleX: 0 } : false}
                  animate={{ scaleX: fill ? 1 : 0 }}
                  transition={{ ...tweens.ink, delay: 0.25 + entranceDelay(u) + index * 0.05 }}
                />
              )}
            </span>
          ))}
        </div>
        <p className="text-sm text-text-muted">
          {exam.revised} of {exam.units} units revised
        </p>
      </div>
    </li>
  );
}
