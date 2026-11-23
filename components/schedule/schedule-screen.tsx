"use client";

import { useState } from "react";
import { useReminderFeed } from "@/components/pulse/reminder-provider";
import { ButtonLink } from "@/components/ds/button";
import { Segmented } from "@/components/ds/segmented";
import { useScheduleData } from "@/lib/schedule/use-schedule-data";
import { ChangesList } from "./changes-list";
import { DeadlinesPanel } from "./deadlines-panel";
import { ExamsPanel } from "./exams-panel";
import { SemesterPanel } from "./semester-panel";
import { WeekEditor } from "./week-editor";
import { Skeleton } from "@/components/ds/skeleton";

const TABS = ["Week", "Exams", "Deadlines", "Semester"] as const;
type Tab = (typeof TABS)[number];

/** Schedule: your week, exams, deadlines and semester settings in one editor (blueprint Step 8). */
export function ScheduleScreen() {
  const data = useScheduleData();
  const { now } = useReminderFeed();
  const [tab, setTab] = useState<Tab>("Week");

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
        <Segmented label="Schedule section" options={TABS} value={tab} onChange={setTab} />
      </header>

      {tab === "Week" && (
        <>
          <WeekEditor data={data} now={now} />
          <ChangesList data={data} now={now} />
        </>
      )}
      {tab === "Exams" && <ExamsPanel data={data} now={now} />}
      {tab === "Deadlines" && <DeadlinesPanel data={data} now={now} />}
      {tab === "Semester" && <SemesterPanel semester={data.semester} now={now} />}
    </div>
  );
}
