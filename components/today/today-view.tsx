"use client";

import { format } from "date-fns";
import { AnimatePresence, LayoutGroup, motion } from "motion/react";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { Backdrop } from "@/components/art/backdrop";
import { RevealText } from "@/components/motion/reveal-text";
import { Segmented } from "@/components/ui/segmented";
import { springs } from "@/lib/motion";
import type { TodayModel } from "@/lib/today/model";
import { useSubjectFocusRoot } from "@/lib/today/focus";
import { isPlainKey, isTypingTarget } from "@/lib/shortcuts";
import { greetingFor } from "@/lib/today/summary";
import { relativeDayLabel } from "@/lib/today/date-view";
import { nextClass } from "@/lib/today/tiles";
import { useViewDate } from "@/lib/today/use-view-date";
import { DateStepper } from "./date-stepper";
import { useEntrance } from "./entrance";
import { ExamHero } from "./exam-hero";
import { FooterRail } from "./footer-rail";
import { DialRings } from "./dial-rings";
import { Instrument } from "./instrument";
import { Ledger } from "./ledger";
import { NowStrip } from "./now-strip";
import { AcademicTileCard } from "./tiles/academic-tile";
import { FocusTile } from "./tiles/focus-tile";
import { NextClassTile } from "./tiles/next-class-tile";
import { OverviewTile } from "./tiles/overview-tile";
import { RecentMaterials } from "./tiles/recent-materials";
import { SemesterTileCard } from "./tiles/semester-tile";
import { TasksTile } from "./tiles/tasks-tile";
import { WeekTile } from "./tiles/week-tile";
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
    if (flight || !model.hasTimetable || model.viewing) return;
    const onKey = (e: KeyboardEvent) => {
      if (!isPlainKey(e) || isTypingTarget(e.target)) return;
      if (e.key === "d" || e.key === "D") setView("Day");
      else if (e.key === "w" || e.key === "W") setView("Week");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [flight, model.hasTimetable, model.viewing]);
  useSubjectFocusRoot(rootRef);
  const viewing = model.viewing;
  const readOnly = !!viewing;
  // another day measures its classes against a fixed instant, never the clock
  const clock = model.refNow;
  const greeting = viewing ? `${format(viewing.date, "EEEE d MMMM")}.` : `${greetingFor(new Date(now).getHours())}, ${name}.`;
  const eyebrow = viewing ? relativeDayLabel(viewing.date, now) : format(now, "EEEE d MMMM");
  const next = useMemo(() => nextClass({ now, viewing: readOnly, classes: model.classes, subjects: model.subjects }), [now, readOnly, model.classes, model.subjects]);
  const liveClasses = model.classes.filter((c) => c.status !== "cancelled").length;
  const tiles = model.tiles;
  const dial = (className: string) => (
    <Instrument
      className={className}
      now={clock}
      classes={model.classes}
      pins={model.pins}
      exam={model.exams[0]}
      hasTimetable={model.hasTimetable}
      interactive={!flight && !readOnly}
      readOnlyDay={readOnly}
      onSkip={onSkipClass}
      onRestore={onRestoreClass}
      onMove={onMoveClass}
      enter={play && !readOnly}
    />
  );

  return (
    <LayoutGroup id="today">
      {/* "Temperature, not alarm" (§G1): a faint amber wash while exams are close */}
      <motion.div
        aria-hidden
        className="pointer-events-none fixed inset-x-0 top-0 -z-0 h-72"
        style={{ background: "radial-gradient(70% 100% at 50% 0%, color-mix(in oklab, var(--urgency-near) 13%, transparent), transparent)" }}
        initial={false}
        animate={{ opacity: season && !readOnly ? 1 : 0 }}
        transition={{ duration: 0.8 }}
      />

      {/* isolate: its own layer above the desk, so the rings behind the dial (z -10) sit over the
          dotted body background and under the cards */}
      <div ref={rootRef} className="relative isolate flex flex-col gap-10" data-viewing={readOnly ? viewing.date : undefined}>
        {readOnly && (
          <div role="note" data-day-banner className="flex flex-wrap items-center justify-between gap-3 rounded-card border border-border bg-surface-2 px-4 py-2.5 text-sm">
            <span>
              Viewing <span className="font-medium">{format(viewing.date, "EEE d MMM")}</span> <span className="text-text-muted">· read-only</span>
            </span>
            <BackToToday />
          </div>
        )}

        <header className="relative flex flex-col items-stretch gap-6 md:flex-row md:items-center md:justify-between md:gap-10" data-masthead>
          {/* the image slot: Sid's picture if one is listed, the engraving otherwise; soft band behind the greeting on a phone */}
          <Backdrop slot="today" className="!w-full opacity-60 md:!w-1/2 md:opacity-60" />
          <div className="relative flex min-w-0 flex-col gap-3">
            <motion.p {...enter(80, 4)} className="font-display text-lg italic text-text-muted">{eyebrow}</motion.p>
            <h1 className="font-display text-[clamp(2.5rem,6.2vw,4.25rem)] leading-[0.98] tracking-[-0.02em]" style={{ fontWeight: 420 }}>
              <RevealText play={play} by="word">{greeting}</RevealText>
            </h1>
            <motion.p {...enter(80, 4)} className="max-w-2xl text-base text-text-muted" data-summary>{model.summary}</motion.p>
            {!flight && (
              <Suspense fallback={null}>
                <DateStepper className="w-fit md:hidden" />
              </Suspense>
            )}
          </div>
          {/* tablet and up: today as a 24-hour ring. A phone gets the Now strip, with the full dial a tap away. */}
          <div className="relative hidden flex-col items-center gap-3 md:flex md:shrink-0">
            <div className="relative">
              <DialRings />
              {dial("w-[min(78vw,20rem)] md:w-56 lg:w-[21rem]")}
            </div>
          </div>
          <NowStrip now={clock} viewing={readOnly} next={next} classCount={liveClasses} hasTimetable={model.hasTimetable} dial={dial("w-full")} />
        </header>

        <AnimatePresence initial={playing} mode="popLayout">
          {season && !readOnly && (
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

        {/* the tiles (A4): three on the first row, four on the second (the Focus tile is hidden on another day, when there are three) */}
        <motion.div {...reveal} className="flex flex-col gap-3 md:gap-4" data-tiles>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-6 md:gap-4 lg:grid-cols-12">
            <SemesterTileCard tile={tiles.semester} span="col-span-1 md:col-span-2 lg:col-span-4" />
            <TasksTile tasks={model.tasks} readOnly={readOnly} dayLabel={viewing ? relativeDayLabel(viewing.date, now) : undefined} onComplete={onCompleteDeadline} onUndo={onUndoDeadline} span="col-span-2 md:col-span-2 lg:col-span-4 max-md:order-last" />
            <NextClassTile next={next} hasTimetable={model.hasTimetable} viewing={readOnly} span="col-span-1 md:col-span-2 lg:col-span-4" />
          </div>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-6 md:gap-4 lg:grid-cols-12">
            <WeekTile week={tiles.week} span={readOnly ? "col-span-2 md:col-span-3 lg:col-span-4" : "col-span-2 md:col-span-3 lg:col-span-3"} />
            <AcademicTileCard tile={tiles.academic} span={readOnly ? "col-span-1 md:col-span-3 lg:col-span-4" : "col-span-1 md:col-span-3 lg:col-span-3"} />
            <OverviewTile slices={tiles.overview} span={readOnly ? "col-span-1 md:col-span-6 lg:col-span-4" : "col-span-1 md:col-span-3 lg:col-span-3"} />
            {!readOnly && <FocusTile span="col-span-2 md:col-span-3 lg:col-span-3 max-md:order-first" />}
          </div>
        </motion.div>

        <motion.div {...reveal}>
          <RecentMaterials items={tiles.recent} hasSubjects={model.subjects.length > 0} readOnly={readOnly} />
        </motion.div>

        <motion.section {...reveal} id="ribbon" className="flex scroll-mt-24 flex-col gap-4" aria-label="Schedule">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-mono text-xs uppercase tracking-widest text-text-faint">{viewing ? format(viewing.date, "EEE d MMM") : view === "Day" ? "Today" : "This week"}</h2>
            {model.hasTimetable && !readOnly && <Segmented label="Timeline range" options={["Day", "Week"] as const} value={view} onChange={setView} />}
          </div>
          {readOnly || view === "Day" || !model.hasTimetable ? (
            <TimelineStrip
              now={clock}
              classes={model.classes}
              pins={model.pins}
              hasTimetable={model.hasTimetable}
              interactive={!flight && !readOnly}
              showNow={!readOnly}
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

        <div className={`grid items-start gap-10 ${readOnly ? "" : "lg:grid-cols-[minmax(0,1fr)_340px]"}`}>
          <motion.div {...reveal} className="min-w-0">
            <SubjectDeck subjects={model.subjects} now={now} flight={flight} enter={false} readOnly={readOnly} />
          </motion.div>

          {!readOnly && (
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
          )}
        </div>

        {!readOnly && (
          <motion.div {...reveal}>
            <FooterRail resume={model.resume} hasSubjects={model.subjects.length > 0} flight={flight} />
          </motion.div>
        )}
      </div>
    </LayoutGroup>
  );
}

/** "Back to today" in the day banner: clears `?date=` in place. */
function BackToToday() {
  return (
    <Suspense fallback={null}>
      <BackInner />
    </Suspense>
  );
}
function BackInner() {
  const { today } = useViewDate();
  return (
    <button type="button" onClick={today} className="rounded-pill border border-border-strong px-3 py-1 text-xs transition-colors hover:bg-surface-3 pointer-coarse:min-h-11">
      Back to today
    </button>
  );
}
