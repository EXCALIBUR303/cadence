"use client";

import Link from "next/link";
import { useState } from "react";
import { useReminderFeed } from "@/components/pulse/reminder-provider";
import { Segmented } from "@/components/ui/segmented";
import { useScheduleData } from "@/lib/schedule/use-schedule-data";
import { ChangesList } from "./changes-list";
import { DeadlinesPanel } from "./deadlines-panel";
import { ExamsPanel } from "./exams-panel";
import { SemesterPanel } from "./semester-panel";
import { WeekEditor } from "./week-editor";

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
        <div className="skeleton h-14 w-72" />
        <div className="skeleton h-[560px] w-full" />
      </div>
    );
  }

  if (data === null) {
    return (
      <section className="flex flex-col gap-4 pt-6">
        <h1 className="font-display text-5xl">Schedule</h1>
        <p className="max-w-xl text-text-muted">Set up your semester first and your timetable, exams and deadlines will live here.</p>
        <Link href="/onboarding" className="w-fit rounded-pill bg-accent px-5 py-2 text-sm font-medium text-accent-fg">
          Set up Cadence
        </Link>
      </section>
    );
  }

  return (
    <div className="flex flex-col gap-8">
      <header className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
        <div>
          <p className="font-mono text-xs uppercase tracking-widest text-text-faint">{data.semester.label}</p>
          <h1 className="font-display text-5xl leading-tight">Schedule</h1>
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
