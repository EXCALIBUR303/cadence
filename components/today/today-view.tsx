"use client";

import { format } from "date-fns";
import { AnimatePresence, LayoutGroup, motion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { RevealText } from "@/components/motion/reveal-text";
import { Segmented } from "@/components/ui/segmented";
import { springs } from "@/lib/motion";
import type { TodayModel } from "@/lib/today/model";
import { useSubjectFocusRoot } from "@/lib/today/focus";
import { isPlainKey, isTypingTarget } from "@/lib/shortcuts";
import { greetingFor } from "@/lib/today/summary";
import { useEntrance } from "./entrance";
import { ExamHero } from "./exam-hero";
import { FooterRail } from "./footer-rail";
import { DialRings } from "./dial-rings";
import { Instrument } from "./instrument";
import { Ledger } from "./ledger";
import type { MoveClass } from "./ribbon-popover";
import { SubjectDeck } from "./subject-deck";
import { TimelineStrip, WeekGrid } from "./timeline-strip";

type View = "Day" | "Week";

/**
 * The Today composition, "The Almanac" (docs/redesign): masthead → exam card → ribbon
 * (timeline) → register (subjects) beside the ledger (exams + deadlines) → footer rail.
 * Pure presentation: the live page and onboarding's assembly frame feed it the same
 * `TodayModel`, so the hand-off between them is pixel-identical.
 *
 * Exam season (nearest exam ≤ 7 days): that exam becomes a full-width hero above the
 * timeline, the rest of the page glides down (layout spring) and a faint warm glow
 * washes in behind the header. Out of season it is just another row in the rail.
 */
export function TodayView({
  name,
  now,
  model,
  flight = false,
  onCompleteDeadline = () => {},
  onUndoDeadline = () => {},
  onSkipClass = () => {},
  onRestoreClass = () => {},
  onMoveClass,
}: {
  name: string;
  now: number;
  model: TodayModel;
  flight?: boolean;
  onCompleteDeadline?: (id: string) => void;
  onUndoDeadline?: (id: string) => void;
  /** "Skipping today" from a ribbon block or dial arc, and its Undo (the exception to remove) */
  onSkipClass?: (slotId: string, date: string) => void;
  onRestoreClass?: (exceptionId: string) => void;
  /** "Move today's class…": a new time for that date only */
  onMoveClass?: MoveClass;
}) {
  const [view, setView] = useState<View>("Day");
  const season = model.season;
  // the exam card's stepper may be showing a later exam than the nearest one; the rail lists the rest
  const [examIdx, setExamIdx] = useState(0);
  const shownExam = season ? model.examsSoon[Math.min(examIdx, model.examsSoon.length - 1)] : undefined;
  const railExams = shownExam ? model.exams.filter((e) => e.id !== shownExam.id) : model.exams;
  const flow = { layout: "position" as const, transition: springs.smooth };
  // entrance: a section rises (≤ 12 px) and fades in at its slot in the sequence (ANIMATION_SYSTEM §3).
  // Delays sit on opacity/y only, so later layout springs are never delayed.
  const enter = (ms: number, y = 8) =>
    playing
      ? {
          // no `layout` while the entrance runs: measuring layout mid-animation thrashes frames
          initial: { opacity: 0, y },
          animate: { opacity: 1, y: 0 },
          transition: { ...springs.smooth, opacity: { duration: 0.4, ease: "easeOut" as const, delay: ms / 1000 }, y: { ...springs.settle, delay: ms / 1000 } },
        }
      : flow;
  const { play, playing } = useEntrance(flight);
  // below the first screen: on the entrance visit, each section fades and rises 8 px once as it
  // scrolls into view (PLAN_V2 §3.2). Every other visit, and reduced motion, it's simply there.
  const reveal = play
    ? {
        initial: { opacity: 0, y: 8 },
        whileInView: { opacity: 1, y: 0 },
        viewport: { once: true, amount: 0.12 },
        transition: { ...springs.smooth, opacity: { duration: 0.45, ease: "easeOut" as const }, y: springs.settle },
      }
    : flow;
  const rootRef = useRef<HTMLDivElement>(null);
  // D / W switch the timeline between Day and Week (never while typing, never in onboarding's hand-off)
  useEffect(() => {
    if (flight || !model.hasTimetable) return;
    const onKey = (e: KeyboardEvent) => {
      if (!isPlainKey(e) || isTypingTarget(e.target)) return;
      if (e.key === "d" || e.key === "D") setView("Day");
      else if (e.key === "w" || e.key === "W") setView("Week");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [flight, model.hasTimetable]);
  useSubjectFocusRoot(rootRef);
  const greeting = `${greetingFor(new Date(now).getHours())}, ${name}.`;

  return (
    <LayoutGroup id="today">
      {/* "Temperature, not alarm" (§G1): a faint amber wash while exams are close */}
      <motion.div
        aria-hidden
        className="pointer-events-none fixed inset-x-0 top-0 -z-0 h-72"
        style={{ background: "radial-gradient(70% 100% at 50% 0%, color-mix(in oklab, var(--urgency-near) 13%, transparent), transparent)" }}
        initial={false}
        animate={{ opacity: season ? 1 : 0 }}
        transition={{ duration: 0.8 }}
      />

      {/* isolate: its own layer above the desk, so the rings behind the dial (z -10) sit over the
          dotted body background and under the cards */}
      <div ref={rootRef} className="relative isolate flex flex-col gap-10">
        <header className="flex flex-col items-stretch gap-8 md:flex-row md:items-center md:justify-between md:gap-10">
          <div className="flex min-w-0 flex-col gap-3">
            <motion.p {...enter(80, 4)} className="font-display text-lg italic text-text-muted">{format(now, "EEEE d MMMM")}</motion.p>
            <h1 className="font-display text-[clamp(2.75rem,6.2vw,4.25rem)] leading-[0.98] tracking-[-0.02em]" style={{ fontWeight: 420 }}>
              <RevealText play={play} by="word">{greeting}</RevealText>
            </h1>
            <motion.p {...enter(80, 4)} className="max-w-2xl text-base text-text-muted">{model.summary}</motion.p>
          </div>
          {/* the one illustration: today as a 24-hour ring, centred under the greeting on phones */}
          <div className="flex flex-col items-center gap-3 md:shrink-0">
            <div className="relative">
              <DialRings />
              <Instrument
                className="w-[min(78vw,20rem)] md:w-64 lg:w-[21rem]"
                now={now}
                classes={model.classes}
                pins={model.pins}
                exam={model.exams[0]}
                hasTimetable={model.hasTimetable}
                interactive={!flight}
                onSkip={onSkipClass}
                onRestore={onRestoreClass}
                onMove={onMoveClass}
                enter={play}
              />
            </div>
            {/* a quiet cue on phones, where the ring fills the first screen; it never moves */}
            <p aria-hidden className="font-mono text-[0.65rem] uppercase tracking-widest text-text-faint md:hidden">
              Today&apos;s plan ↓
            </p>
          </div>
        </header>

        <AnimatePresence initial={playing} mode="popLayout">
          {season && (
            <motion.div
              key="season-banner"
              {...flow}
              initial={{ opacity: 0, y: playing ? 10 : -14 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8, transition: { duration: 0.14 } }}
              transition={playing ? { ...springs.settle, opacity: { duration: 0.4, delay: 0.2 }, y: { ...springs.settle, delay: 0.2 } } : flow.transition}
            >
              <ExamHero exams={model.examsSoon} index={examIdx} onIndexChange={setExamIdx} now={now} enter={playing} />
            </motion.div>
          )}
        </AnimatePresence>

        <motion.section {...reveal} className="flex flex-col gap-4" aria-label="Schedule">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-mono text-xs uppercase tracking-widest text-text-faint">{view === "Day" ? "Today" : "This week"}</h2>
            {model.hasTimetable && <Segmented label="Timeline range" options={["Day", "Week"] as const} value={view} onChange={setView} />}
          </div>
          {view === "Day" || !model.hasTimetable ? (
            <TimelineStrip
              now={now}
              classes={model.classes}
              pins={model.pins}
              hasTimetable={model.hasTimetable}
              interactive={!flight}
              enter={false}
              onSkipClass={onSkipClass}
              onRestoreClass={onRestoreClass}
              onMoveClass={onMoveClass}
              onCompleteDeadline={onCompleteDeadline}
            />
          ) : (
            <WeekGrid week={model.week} now={now} />
          )}
        </motion.section>

        <div className="grid items-start gap-10 lg:grid-cols-[minmax(0,1fr)_340px]">
          <motion.div {...reveal} className="min-w-0">
            <SubjectDeck subjects={model.subjects} now={now} flight={flight} enter={false} />
          </motion.div>

          <motion.div {...reveal}>
            <Ledger
              exams={railExams}
              hasAnyExam={model.exams.length > 0}
              deadlines={model.deadlines}
              overdue={model.overdue}
              now={now}
              onComplete={onCompleteDeadline}
              onUndo={onUndoDeadline}
            />
          </motion.div>
        </div>

        <motion.div {...reveal}>
          <FooterRail resume={model.resume} hasSubjects={model.subjects.length > 0} flight={flight} />
        </motion.div>
      </div>
    </LayoutGroup>
  );
}
