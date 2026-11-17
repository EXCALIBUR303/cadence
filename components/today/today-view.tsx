"use client";

import { AnimatePresence, LayoutGroup, motion } from "motion/react";
import { useState } from "react";
import { Segmented } from "@/components/ui/segmented";
import { springs } from "@/lib/motion";
import type { TodayModel } from "@/lib/today/model";
import { greetingFor } from "@/lib/today/summary";
import { ContinueStrip } from "./continue-strip";
import { DeadlineList } from "./deadline-list";
import { ExamHero } from "./exam-hero";
import { ExamRail } from "./exam-rail";
import { SubjectDeck } from "./subject-deck";
import { TimelineStrip, WeekGrid } from "./timeline-strip";

type View = "Day" | "Week";

/**
 * The Today composition (blueprint §C, Concept 1 "Timeline River").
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
}: {
  name: string;
  now: number;
  model: TodayModel;
  flight?: boolean;
  onCompleteDeadline?: (id: string) => void;
  onUndoDeadline?: (id: string) => void;
}) {
  const [view, setView] = useState<View>("Day");
  const season = model.season;
  const railExams = season ? model.exams.filter((e) => e.id !== season.id) : model.exams;
  const flow = { layout: "position" as const, transition: springs.smooth };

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

      <div className="relative flex flex-col gap-8">
        <motion.header {...flow}>
          <h1 className="font-display text-4xl sm:text-5xl">
            {greetingFor(new Date(now).getHours())}, {name}.
          </h1>
          <p className="mt-2 text-text-muted">{model.summary}</p>
        </motion.header>

        <AnimatePresence initial={false} mode="popLayout">
          {season && (
            <motion.div
              key="season-banner"
              {...flow}
              initial={{ opacity: 0, y: -14 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8, transition: { duration: 0.14 } }}
            >
              <ExamHero exam={season} now={now} />
            </motion.div>
          )}
        </AnimatePresence>

        <motion.section {...flow} className="flex flex-col gap-3" aria-label="Schedule">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-mono text-xs uppercase tracking-widest text-text-faint">{view === "Day" ? "Today" : "This week"}</h2>
            {model.hasTimetable && <Segmented label="Timeline range" options={["Day", "Week"] as const} value={view} onChange={setView} />}
          </div>
          {view === "Day" || !model.hasTimetable ? (
            <TimelineStrip now={now} classes={model.classes} pins={model.pins} hasTimetable={model.hasTimetable} />
          ) : (
            <WeekGrid week={model.week} now={now} />
          )}
        </motion.section>

        <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_320px]">
          <motion.div {...flow} className="flex min-w-0 flex-col gap-6">
            <SubjectDeck subjects={model.subjects} flight={flight} />
            <ContinueStrip resume={model.resume} hasSubjects={model.subjects.length > 0} />
          </motion.div>

          <motion.aside {...flow} className="flex flex-col gap-8">
            <ExamRail exams={railExams} now={now} hasAny={model.exams.length > 0} />
            <DeadlineList deadlines={model.deadlines} overdue={model.overdue} onComplete={onCompleteDeadline} onUndo={onUndoDeadline} />
          </motion.aside>
        </div>
      </div>
    </LayoutGroup>
  );
}
