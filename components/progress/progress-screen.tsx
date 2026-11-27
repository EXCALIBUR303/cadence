"use client";

import { useEffect, useMemo } from "react";
import Link from "next/link";
import { ConsistencyGrid, DeadlineLoadChart, ExamReadinessChart, SemesterRing, SubjectProgressChart, UnitGrid, WeeklyActivityChart } from "@/components/charts";
import { EmptyState } from "@/components/ds/empty-state";
import { Stat } from "@/components/ds/stat";
import { useNow } from "@/lib/clock";
import { consistency, deadlineLoad, examReadiness, focusBlocks, ratio, revisionProgress, semesterProgress, studyTotalMs, weeklyActivity } from "@/lib/analytics";
import { NO_PROGRESS, bySoonestExam, loadProgress, studyTimeLabel } from "@/lib/progress/load";
import { useLiveQuery } from "@/lib/repositories/react";
import { subjectHref } from "@/lib/routes";
import { parseDay } from "@/lib/analytics/time";

/**
 * Progress (docs/v3 §6.3): the whole semester at a glance, from the same analytics functions
 * Today's tiles use. Every chart has a legend, a tooltip, a "Show as table" switch, and an empty
 * state that says what will fill it. A subject's bar opens that subject.
 */
export function ProgressScreen() {
  const now = useNow();
  const data = useLiveQuery((r) => loadProgress(r), [], { cacheKey: "progress-inputs" });
  const d = data ?? NO_PROGRESS;

  const m = useMemo(() => {
    if (!now) return undefined;
    const subjects = bySoonestExam(d.subjects, d.exams, now);
    const rev = revisionProgress(subjects, d.groups, d.materials);
    return {
      rev,
      time: d.semester ? semesterProgress(d.semester, now) : undefined,
      studyMs: d.semester ? studyTotalMs(d.sessions, parseDay(d.semester.startDate), now) : 0,
      activity: weeklyActivity(d.sessions, now, 28),
      focus: focusBlocks(d.focus, now, 28),
      cons: consistency(d.sessions, now, 12),
      readiness: examReadiness(d.exams, d.groups, d.materials, now),
      load: deadlineLoad(d.deadlines, now, 14),
    };
  }, [d, now]);

  // A link to /progress#activity arrives before the charts exist (the page is a skeleton until its
  // data has been read), so the browser's own jump to the hash finds nothing. Once there is
  // something to scroll to, go there, once.
  const ready = !!data && !!m;
  useEffect(() => {
    if (!ready) return;
    const id = decodeURIComponent(window.location.hash.slice(1));
    if (id) document.getElementById(id)?.scrollIntoView({ block: "start" });
  }, [ready]);

  if (!data || !m) return <ProgressSkeleton />;
  if (!d.semester || !m.time) {
    return (
      <section className="flex flex-col gap-4 pt-6">
        <h1 className="font-display text-5xl">Analytics</h1>
        <EmptyState title="Set up your semester first" action={<Link href="/onboarding" className="rounded-pill bg-accent px-5 py-2.5 text-sm font-medium text-accent-fg">Set up my semester</Link>}>
          Once Cadence knows your dates, subjects and PDFs, this page shows how the semester is going.
        </EmptyState>
      </section>
    );
  }

  const weeksLeft = Math.max(0, m.time.weeks - m.time.week);
  const overall = m.rev.overall;
  const rev = ratio(overall);
  const study = studyTimeLabel(m.studyMs);
  return (
    <div className="flex flex-col gap-8 pb-8" data-progress>
      <header className="flex flex-col gap-1">
        <p className="font-display text-lg italic text-text-muted">{d.semester.label}</p>
        <h1 className="font-display text-[clamp(2.5rem,6vw,4rem)] leading-[0.98] tracking-[-0.02em]" style={{ fontWeight: 420 }}>Analytics</h1>
        <p className="max-w-2xl text-base text-text-muted">How the semester is going: time, reading, exams and effort.</p>
      </header>

      {/* row 1: the semester ring, large, with three stats */}
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]" data-progress-row="1">
        <SemesterRing time={m.time} revision={overall} />
        <div className="grid grid-cols-3 items-start gap-4 rounded-panel border border-border bg-surface-2 p-4 sm:p-5 lg:grid-cols-1 lg:gap-6" aria-label="Semester in numbers" role="group">
          <Stat label="Weeks left" value={weeksLeft} detail={`Week ${m.time.week} of ${m.time.weeks}`} />
          <Stat label="PDFs revised" value={overall.revised} detail={rev === null ? "No PDFs yet" : `of ${overall.total}`} />
          {m.studyMs > 0 ? <Stat label="Study time" value={study.value} unit={study.unit} detail="this semester" /> : <Stat label="Study time" value="–" detail="Read a PDF in Study" />}
        </div>
      </div>

      <div id="subjects" className="scroll-mt-24" data-progress-row="2">
        <SubjectProgressChart subjects={m.rev.subjects} hrefFor={subjectHref} />
      </div>

      <div className="grid gap-4 lg:grid-cols-2" data-progress-row="3">
        <div id="units" className="scroll-mt-24 min-w-0"><UnitGrid subjects={m.rev.subjects} /></div>
        <ExamReadinessChart exams={m.readiness} />
      </div>

      <div id="activity" className="grid scroll-mt-24 gap-4 lg:grid-cols-2" data-progress-row="4">
        <WeeklyActivityChart activity={m.activity} focus={m.focus} />
        <ConsistencyGrid data={m.cons} />
      </div>

      <div id="deadlines" className="scroll-mt-24" data-progress-row="5">
        <DeadlineLoadChart load={m.load} />
      </div>
    </div>
  );
}

function ProgressSkeleton() {
  return (
    <div className="flex flex-col gap-8" aria-busy="true" aria-label="Loading Analytics">
      <div className="flex flex-col gap-3">
        <div className="skeleton h-5 w-40" />
        <div className="skeleton h-14 w-64" />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="skeleton h-64" />
        <div className="skeleton h-64" />
      </div>
      <div className="skeleton h-72" />
    </div>
  );
}
