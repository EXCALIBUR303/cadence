"use client";

import {
  ConsistencyGrid,
  DeadlineLoadChart,
  ExamReadinessChart,
  SemesterRing,
  SubjectProgressChart,
  UnitGrid,
  WeeklyActivityChart,
} from "@/components/charts";
import { consistency, deadlineLoad, examReadiness, focusBlocks, revisionProgress, semesterProgress, weeklyActivity } from "@/lib/analytics";
import { CHART_NOW, DEADLINES, EXAMS, GROUPS, HISTORY, MATERIALS, SEMESTER, SUBJECTS } from "@/lib/dev/chart-fixtures";

/**
 * Every chart with fixed data (lib/dev/chart-fixtures.ts), computed by the same analytics
 * functions the app uses, and again with nothing, so the empty states can be seen. e2e/charts.spec.ts
 * checks the numbers on this page against those functions.
 */
export function ChartsDemo() {
  const rev = revisionProgress(SUBJECTS, GROUPS, MATERIALS);
  const time = semesterProgress(SEMESTER, CHART_NOW);
  const activity = weeklyActivity(HISTORY.sessions, CHART_NOW, 28);
  const focus = focusBlocks(HISTORY.focus, CHART_NOW, 28);
  const cons = consistency(HISTORY.sessions, CHART_NOW, 12);
  const readiness = examReadiness(EXAMS, GROUPS, MATERIALS, CHART_NOW);
  const load = deadlineLoad(DEADLINES, CHART_NOW, 14);

  const none = {
    rev: revisionProgress([], [], []),
    activity: weeklyActivity([], CHART_NOW, 28),
    focus: focusBlocks([], CHART_NOW, 28),
    cons: consistency([], CHART_NOW, 12),
    load: deadlineLoad([], CHART_NOW, 14),
  };

  return (
    <div className="mx-auto flex w-full max-w-[1180px] flex-col gap-10 px-5 py-8 sm:px-8">
      <header className="flex flex-col gap-1">
        <p className="type-label">Dev · charts</p>
        <h1 className="type-section">Charts</h1>
        <p className="max-w-[60ch] text-sm text-text-muted">Fixed data, dated Tuesday 24 November 2026. Every number comes from lib/analytics.</p>
      </header>

      <section aria-label="With data" data-demo="data" className="grid gap-4 lg:grid-cols-2">
        <SemesterRing time={time} revision={rev.overall} />
        <SubjectProgressChart subjects={rev.subjects} />
        <UnitGrid subjects={rev.subjects} />
        <WeeklyActivityChart activity={activity} focus={focus} />
        <ConsistencyGrid data={cons} />
        <ExamReadinessChart exams={readiness} />
        <DeadlineLoadChart load={load} />
      </section>

      <section aria-label="With no data" data-demo="empty" className="flex flex-col gap-4">
        <h2 className="type-label">With nothing yet</h2>
        <div className="grid gap-4 lg:grid-cols-2">
          <SubjectProgressChart subjects={none.rev.subjects} testId="empty-subject-progress" />
          <UnitGrid subjects={none.rev.subjects} testId="empty-unit-grid" />
          <WeeklyActivityChart activity={none.activity} focus={none.focus} testId="empty-weekly-activity" />
          <ConsistencyGrid data={none.cons} testId="empty-consistency" />
          <ExamReadinessChart exams={[]} testId="empty-exam-readiness" />
          <DeadlineLoadChart load={none.load} testId="empty-deadline-load" />
        </div>
      </section>
    </div>
  );
}
