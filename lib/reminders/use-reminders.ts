"use client";

import { addDays, startOfDay } from "date-fns";
import { usePathname } from "next/navigation";
import { useCallback, useMemo, useState } from "react";
import { useClock, useNow } from "@/lib/clock";
import { useFocus } from "@/lib/focus";
import { getRepositories } from "@/lib/repositories";
import { useLiveQuery } from "@/lib/repositories/react";
import { expandOccurrences, type Occurrence } from "@/lib/schedule/recurrence";
import {
  evaluateReminders,
  presentEvents,
  type Evaluation,
  type PresentedEvent,
  type ReminderEvent,
} from "@/lib/schedule/reminders";
import type { Deadline, Exam, Subject, User } from "@/lib/db/types";
import { contextForPath } from "./context";
import { loadDelivered, markDelivered, saveDelivered, type DeliveredMap } from "./delivered";

export interface ReminderFeed {
  now: number;
  /** false until the first read of the local database has finished */
  ready: boolean;
  /** true when a user + semester exist (i.e. onboarding has happened) */
  hasSemester: boolean;
  evaluation: Evaluation;
  subjects: Record<string, Subject>;
  /** Raw data the feed already reads — Today renders from this instead of re-querying. */
  data?: {
    user: User;
    subjects: Subject[];
    exams: Exam[];
    deadlines: Deadline[];
    hasTimetable: boolean;
  };
  /** Expanded classes from the start of today through the next 7 days (skipped ones excluded: Pulse never counts down to them). */
  occurrences: Occurrence[];
  /** The classes in that window the student skipped (cancelled exceptions): Today greys them out and offers Undo. */
  skipped: Occurrence[];
  /** Events to surface right now (never delivered before, allowed in this context). */
  show: PresentedEvent[];
  /** Nudges held back by a running focus block. */
  queued: PresentedEvent[];
  /** Record that an event was shown/handled so it never fires again. */
  deliver: (events: ReminderEvent[]) => void;
  snooze: (event: ReminderEvent, minutes?: number) => Promise<void>;
  skipClass: (event: ReminderEvent) => Promise<void>;
  completeDeadline: (event: ReminderEvent) => Promise<void>;
}

const EMPTY: Evaluation = { targets: [], overdue: [], events: [] };

/**
 * Everything the Pulse needs: reads the local database live, expands the timetable
 * into occurrences, runs the reminder engine at the app clock's "now", and applies
 * the per-route presentation rules.
 */
export function useReminders(): ReminderFeed {
  const now = useNow();
  const pathname = usePathname();
  const focusActive = useFocus((s) => s.active);
  const context = contextForPath(pathname);

  const bundle = useLiveQuery(async (r) => {
    const user = await r.users.current();
    const semester = user ? await r.semesters.current(user.id) : undefined;
    if (!user || !semester) return { semester: undefined } as const;
    const [subjects, slots, exams, deadlines, reminders] = await Promise.all([
      r.subjects.listBySemester(semester.id, { includeArchived: true }),
      r.slots.listBySemester(semester.id),
      r.exams.listAll(),
      r.deadlines.listPending(),
      r.reminders.listAll(),
    ]);
    const exceptions = await r.slotExceptions.listForSlots(slots.map((s) => s.id));
    return { user, semester, subjects, slots, exams, deadlines, reminders, exceptions } as const;
  }, [], { cacheKey: "reminders-bundle" });

  const dayStart = startOfDay(now).getTime();
  const expanded = useMemo<{ occurrences: Occurrence[]; skipped: Occurrence[] }>(() => {
    if (!bundle || !bundle.semester) return { occurrences: [], skipped: [] };
    const all = expandOccurrences({
      slots: bundle.slots,
      exceptions: bundle.exceptions,
      semester: bundle.semester,
      from: dayStart,
      to: addDays(new Date(dayStart), 7),
      includeCancelled: true,
    });
    return { occurrences: all.filter((o) => o.status !== "cancelled"), skipped: all.filter((o) => o.status === "cancelled") };
  }, [bundle, dayStart]);
  const { occurrences, skipped } = expanded;

  const evaluation = useMemo<Evaluation>(() => {
    if (!bundle || !bundle.semester) return EMPTY;
    return evaluateReminders({
      now,
      occurrences,
      exams: bundle.exams,
      deadlines: bundle.deadlines,
      reminders: bundle.reminders,
      subjectNames: Object.fromEntries(bundle.subjects.map((s) => [s.id, s.name])),
    });
    // `now` changes every tick on purpose
  }, [bundle, now, occurrences]);

  const data = useMemo(
    () =>
      bundle && bundle.semester
        ? {
            user: bundle.user,
            subjects: bundle.subjects.filter((s) => !s.archived),
            exams: bundle.exams,
            deadlines: bundle.deadlines,
            hasTimetable: bundle.slots.length > 0,
          }
        : undefined,
    [bundle],
  );

  const subjects = useMemo(
    () => Object.fromEntries((bundle && bundle.semester ? bundle.subjects : []).map((s) => [s.id, s])),
    [bundle],
  );

  // ---- delivered keys (persisted so a reload doesn't repeat a nudge)
  // Lazy init: reads storage once on the client; on the server it is simply {}.
  // (`now = 0` keeps every stored entry; pruning happens on the next write.)
  const [delivered, setDelivered] = useState<DeliveredMap>(() =>
    loadDelivered(typeof localStorage === "undefined" ? undefined : localStorage, 0),
  );

  const deliver = useCallback((events: ReminderEvent[]) => {
    if (events.length === 0) return;
    setDelivered((prev) => {
      const next = markDelivered(prev, events.map((e) => e.key), Date.now());
      saveDelivered(typeof localStorage === "undefined" ? undefined : localStorage, next);
      return next;
    });
  }, []);

  const { show, queued } = useMemo(
    () => presentEvents(evaluation.events, { context, focusActive, delivered: Object.keys(delivered) }),
    [evaluation.events, context, focusActive, delivered],
  );

  // ---- actions
  const snooze = useCallback(async (event: ReminderEvent, minutes = 10) => {
    const until = Date.now() + useClock.getState().offsetMs + minutes * 60_000;
    await getRepositories().reminders.snoozeSource(event.target.sourceType, event.target.sourceId, until);
  }, []);

  const skipClass = useCallback(async (event: ReminderEvent) => {
    const { target } = event;
    if (target.kind !== "class" || !target.date) return;
    // an extra class is its own exception: skipping it removes it. Cancelling its slot on that
    // date would skip the regular class instead and leave the extra ringing.
    if (target.status === "extra") {
      if (target.exceptionId) await getRepositories().slotExceptions.restore(target.exceptionId);
      return;
    }
    await getRepositories().slotExceptions.cancel(target.sourceId, target.date);
  }, []);

  const completeDeadline = useCallback(async (event: ReminderEvent) => {
    if (event.target.kind === "deadline") await getRepositories().deadlines.setDone(event.target.id, true);
  }, []);

  return {
    now,
    ready: bundle !== undefined,
    hasSemester: !!bundle && !!bundle.semester,
    evaluation,
    subjects,
    data,
    occurrences,
    skipped,
    show,
    queued,
    deliver,
    snooze,
    skipClass,
    completeDeadline,
  };
}
