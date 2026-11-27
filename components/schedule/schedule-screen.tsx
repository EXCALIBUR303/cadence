"use client";

import { useReminderFeed } from "@/components/pulse/reminder-provider";
import { ButtonLink } from "@/components/ds/button";
import { Segmented } from "@/components/ds/segmented";
import { SCHEDULE_TABS, TAB_LABEL, weekStart, type CalendarView } from "@/lib/schedule/calendar";
import { useScheduleData } from "@/lib/schedule/use-schedule-data";
import { useScheduleView } from "@/lib/schedule/use-schedule-view";
import { ChangesList } from "./changes-list";
import { DeadlinesPanel } from "./deadlines-panel";
import { ExamsPanel } from "./exams-panel";
import { SemesterPanel } from "./semester-panel";
import { MonthGrid } from "./month-grid";
import { PeriodStepper } from "./period-stepper";
import { WeekEditor } from "./week-editor";
import { Skeleton } from "@/components/ds/skeleton";

const VIEWS: readonly CalendarView[] = ["week", "month"];

/**
 * Schedule (docs/v3 §6.6): Calendar (Week | Month), Exams, Deadlines and Semester in one place. The
 * tab, the view and the day are in the URL, so the sidebar's Calendar item and Today's links can
 * land on the right one. Needs a Suspense boundary (the page has one).
 */
export function ScheduleScreen() {
  const data = useScheduleData();
  const { now } = useReminderFeed();
  const { tab, view, anchor, dated, go } = useScheduleView();

  if (data === undefined) {
    return (
      <div className="flex flex-col gap-6" aria-busy="true" aria-label="Loading schedule">
        <Skeleton className="h-14 w-72" />
        <Skeleton className="h-[560px] w-full" />
      </div>
    );
  }

  if (data === null) {
    return (
      <section className="flex flex-col gap-4 pt-6">
        <h1 className="type-display">Schedule</h1>
        <p className="max-w-xl text-text-muted">Set up your semester first and your timetable, exams and deadlines will live here.</p>
        <ButtonLink href="/onboarding" variant="primary" className="w-fit">
          Set up Cadence
        </ButtonLink>
      </section>
    );
  }

  return (
    <div className="flex flex-col gap-8">
      <header className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
        <div>
          <p className="type-label">{data.semester.label}</p>
          <h1 className="type-display mt-2">Schedule</h1>
        </div>
        <Segmented label="Schedule section" options={SCHEDULE_TABS} value={tab} onChange={(t) => go({ tab: t })} format={(t) => TAB_LABEL[t]} />
      </header>

      {tab === "calendar" && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Segmented label="Calendar view" options={VIEWS} value={view} onChange={(v) => go({ view: v })} format={(v) => (v === "week" ? "Week" : "Month")} />
            {/* from tablet up the stepper lives in the top bar; on a phone it is here */}
            <PeriodStepper className="md:hidden" />
          </div>
          {view === "week" ? (
            <>
              <WeekEditor data={data} now={now} weekStart={weekStart(anchor)} selected={dated ? anchor : undefined} />
              <ChangesList data={data} now={now} />
            </>
          ) : (
            <MonthGrid data={data} now={now} anchor={anchor} onOpenWeek={(day) => go({ view: "week", date: day })} />
          )}
        </>
      )}
      {tab === "exams" && <ExamsPanel data={data} now={now} />}
      {tab === "deadlines" && <DeadlinesPanel data={data} now={now} />}
      {tab === "semester" && <SemesterPanel semester={data.semester} now={now} />}
    </div>
  );
}
