"use client";

import Link from "next/link";
import { addDays } from "date-fns";
import { useMemo } from "react";
import { useReminderFeed } from "@/components/pulse/reminder-provider";
import { getRepositories } from "@/lib/repositories";
import { useLiveQuery } from "@/lib/repositories/react";
import { useSubjectsData } from "@/lib/subjects/use-subjects-data";
import { expandOccurrences } from "@/lib/schedule/recurrence";
import { loadTodayExtras } from "@/lib/today/extras";
import { useViewDate } from "@/lib/today/use-view-date";
import { buildTodayModel } from "@/lib/today/model";
import { TodayView } from "./today-view";

/** Cache key shared with onboarding, which primes it so the hand-off never shows a skeleton. */
export const TODAY_EXTRAS_KEY = "today-extras";

/** Live Today. Reads the shell's reminder feed plus study-progress extras — no duplicate subscriptions. */
export function TodayScreen() {
  const feed = useReminderFeed();
  const { data, occurrences: feedOccurrences, skipped: feedSkipped, now, ready } = feed;
  // `/today?date=…` shows another day, read-only. The feed only covers the next week, so that day's
  // classes are expanded here from the same timetable.
  const { viewing } = useViewDate();
  const dayBundle = useLiveQuery(
    async (r) => {
      if (viewing === undefined) return undefined;
      const user = await r.users.current();
      const semester = user ? await r.semesters.current(user.id) : undefined;
      if (!semester) return undefined;
      const slots = await r.slots.listBySemester(semester.id);
      return { semester, slots, exceptions: await r.slotExceptions.listForSlots(slots.map((x) => x.id)) };
    },
    [viewing],
    { cacheKey: `today-day-${viewing ?? "none"}` },
  );
  const dayOcc = useMemo(() => {
    if (viewing === undefined || !dayBundle) return undefined;
    const all = expandOccurrences({ slots: dayBundle.slots, exceptions: dayBundle.exceptions, semester: dayBundle.semester, from: viewing, to: addDays(new Date(viewing), 1), includeCancelled: true });
    return { occurrences: all.filter((o) => o.status !== "cancelled"), skipped: all.filter((o) => o.status === "cancelled") };
  }, [viewing, dayBundle]);
  const occurrences = useMemo(() => (viewing === undefined ? feedOccurrences : (dayOcc?.occurrences ?? [])), [viewing, feedOccurrences, dayOcc]);
  const skipped = useMemo(() => (viewing === undefined ? feedSkipped : (dayOcc?.skipped ?? [])), [viewing, feedSkipped, dayOcc]);
  const extras = useLiveQuery((r) => loadTodayExtras(r), [], { cacheKey: TODAY_EXTRAS_KEY });
  // Keeps the Subjects data cache warm, so a Register row's page renders in the same commit as the
  // click and React can morph the row into the page header (a page that suspends first can't pair).
  useSubjectsData();

  const model = useMemo(
    () =>
      data && extras
        ? buildTodayModel({
            now,
            subjects: data.subjects,
            exams: data.exams,
            deadlines: data.deadlines,
            occurrences,
            skipped,
            hasTimetable: data.hasTimetable,
            extras,
            viewDate: viewing,
          })
        : undefined,
    [data, extras, occurrences, skipped, now, viewing],
  );

  // no user yet → invite to onboarding (once the first read has finished)
  if (ready && !data) {
    return (
      <section className="flex flex-col gap-4 pt-6">
        <h1 className="font-display text-5xl">Welcome to Cadence.</h1>
        <p className="max-w-xl text-text-muted">Set up your semester first. It takes under a minute.</p>
        <Link href="/onboarding" className="w-fit rounded-pill bg-accent px-5 py-2.5 text-sm font-medium text-accent-fg">
          Set up my semester
        </Link>
      </section>
    );
  }

  // another day: wait for its classes so the ribbon never flashes empty
  if (!model || !data || (viewing !== undefined && !dayOcc)) return <TodaySkeleton />;

  return (
    <TodayView
      name={data.user.name}
      now={now}
      model={model}
      onCompleteDeadline={(id) => void getRepositories().deadlines.setDone(id, true)}
      onUndoDeadline={(id) => void getRepositories().deadlines.setDone(id, false)}
      onSkipClass={(slotId, date) => void getRepositories().slotExceptions.cancel(slotId, date)}
      onRestoreClass={(exceptionId) => void getRepositories().slotExceptions.restore(exceptionId)}
      onMoveClass={(slotId, date, t) => void getRepositories().slotExceptions.move(slotId, date, t.start, t.end, t.room)}
    />
  );
}

/** Same skeleton of the page as the real thing: masthead, exam card, ribbon, register + ledger. */
export function TodaySkeleton() {
  return (
    <div className="flex flex-col gap-10" aria-busy="true" aria-label="Loading Today">
      <div className="flex flex-col gap-3">
        <div className="skeleton h-5 w-40" />
        <div className="skeleton h-16 w-2/3 max-w-xl" />
        <div className="skeleton h-5 w-1/2 max-w-md" />
      </div>
      <div className="flex flex-col gap-4">
        <div className="skeleton h-4 w-16" />
        <div className="skeleton h-28 w-full" />
      </div>
      <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="skeleton h-28" />
          ))}
        </div>
        <div className="skeleton h-80" />
      </div>
    </div>
  );
}
