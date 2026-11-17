import { describe, expect, it } from "vitest";
import type { Deadline, Exam, Reminder } from "@/lib/db/types";
import type { Occurrence } from "@/lib/schedule/recurrence";
import {
  evaluateReminders,
  presentEvents,
  pulseState,
  type EvaluateInput,
} from "@/lib/schedule/reminders";
import { examRailSize, urgencyFor } from "@/lib/schedule/urgency";

const at = (h: number, m = 0, day = 16) => new Date(2026, 10, day, h, m).getTime(); // Nov 2026, local
const MIN = 60_000;

function occ(p: Partial<Occurrence> & Pick<Occurrence, "start" | "end">): Occurrence {
  return {
    id: p.id ?? `slot1@${new Date(p.start).toDateString()}`,
    slotId: p.slotId ?? "slot1",
    subjectId: "signals",
    kind: "lecture",
    date: "2026-11-16",
    status: "scheduled",
    ...p,
  };
}
const deadline = (p: Partial<Deadline> & Pick<Deadline, "dueAt">): Deadline => ({
  id: p.id ?? "hw3",
  title: "HW3",
  kind: "assignment",
  done: false,
  ...p,
});
const exam = (p: Partial<Exam> & Pick<Exam, "startsAt">): Exam => ({
  id: p.id ?? "thermo",
  subjectId: "thermo",
  title: "Thermo midsem",
  kind: "midterm",
  syllabusGroupIds: [],
  status: "upcoming",
  ...p,
});

const input = (now: number, p: Partial<EvaluateInput> = {}): EvaluateInput => ({
  now,
  occurrences: [],
  exams: [],
  deadlines: [],
  reminders: [],
  subjectNames: { signals: "Signals" },
  ...p,
});

describe("classes (default offset: 10 min)", () => {
  const cls = occ({ id: "slot1@2026-11-16", start: at(9), end: at(10) });

  it("a class 9 minutes away raises exactly one nudge — the Step 3 acceptance case", () => {
    const ev = evaluateReminders(input(at(8, 51), { occurrences: [cls] }));
    expect(ev.events).toHaveLength(1);
    expect(ev.events[0]).toMatchObject({
      key: "slot1@2026-11-16:10",
      level: "nudge",
      minutesUntil: 9,
      target: { kind: "class", title: "Signals" },
    });

    const first = presentEvents(ev.events, { context: "today" });
    expect(first.show).toHaveLength(1);
    // once delivered, it never fires again
    const second = presentEvents(ev.events, { context: "today", delivered: [ev.events[0].key] });
    expect(second.show).toEqual([]);
  });

  it("is silent at 15 minutes out and after the class has started", () => {
    expect(evaluateReminders(input(at(8, 45), { occurrences: [cls] })).events).toEqual([]);
    const started = evaluateReminders(input(at(9, 5), { occurrences: [cls] }));
    expect(started.events).toEqual([]);
    expect(started.current?.id).toBe("slot1@2026-11-16");
    expect(started.nextUp).toBeUndefined();
  });

  it("ignores cancelled classes and finished classes", () => {
    const cancelled = { ...cls, status: "cancelled" as const };
    expect(evaluateReminders(input(at(8, 55), { occurrences: [cancelled] })).targets).toEqual([]);
    expect(evaluateReminders(input(at(10, 30), { occurrences: [cls] })).targets).toEqual([]);
  });

  it("offsetsMin [] turns reminders off for that slot; custom offsets are honoured", () => {
    const off: Reminder = { id: "r", sourceType: "slot", sourceId: "slot1", offsetsMin: [], channel: "in_app" };
    expect(evaluateReminders(input(at(8, 55), { occurrences: [cls], reminders: [off] })).events).toEqual([]);

    const early: Reminder = { ...off, offsetsMin: [30] };
    const ev = evaluateReminders(input(at(8, 40), { occurrences: [cls], reminders: [early] }));
    expect(ev.events).toHaveLength(1);
    expect(ev.events[0].key).toBe("slot1@2026-11-16:30");
  });

  it("snooze suppresses events until it expires", () => {
    const snoozed: Reminder = {
      id: "r",
      sourceType: "slot",
      sourceId: "slot1",
      offsetsMin: [10],
      channel: "in_app",
      snoozedUntil: at(8, 58),
    };
    expect(evaluateReminders(input(at(8, 52), { occurrences: [cls], reminders: [snoozed] })).events).toEqual([]);
    expect(evaluateReminders(input(at(8, 59), { occurrences: [cls], reminders: [snoozed] })).events).toHaveLength(1);
  });
});

describe("deadlines (defaults: 24h and 2h before, escalating at 30 min)", () => {
  const due = at(18);

  it("24h before is ambient only: visible in the Pulse, never auto-shown", () => {
    const ev = evaluateReminders(input(at(19, 0, 15), { deadlines: [deadline({ dueAt: due })] }));
    expect(ev.events).toHaveLength(1);
    expect(ev.events[0].level).toBe("ambient");
    expect(presentEvents(ev.events, { context: "today" }).show).toEqual([]);
  });

  it("within 2 hours it nudges", () => {
    const ev = evaluateReminders(input(at(16, 20), { deadlines: [deadline({ dueAt: due })] }));
    expect(ev.events[0]).toMatchObject({ level: "nudge", key: "hw3:120" });
  });

  it("within 30 minutes and not done it escalates to an interrupt — one event per target", () => {
    const ev = evaluateReminders(input(at(17, 40), { deadlines: [deadline({ dueAt: due })] }));
    expect(ev.events).toHaveLength(1);
    expect(ev.events[0]).toMatchObject({ level: "interrupt", key: "hw3:final", minutesUntil: 20 });
  });

  it("done deadlines are silent; past-due ones move to `overdue`", () => {
    const done = evaluateReminders(input(at(17, 40), { deadlines: [deadline({ dueAt: due, done: true })] }));
    expect(done.events).toEqual([]);
    expect(done.targets).toEqual([]);

    const late = evaluateReminders(input(at(18, 5), { deadlines: [deadline({ dueAt: due })] }));
    expect(late.overdue.map((d) => d.id)).toEqual(["hw3"]);
    expect(late.events).toEqual([]);
  });
});

describe("exams", () => {
  const thermo = exam({ startsAt: at(14) });

  it("interrupts on exam morning, not before", () => {
    // before 07:00 only the ambient 24h event exists — nothing auto-shows
    const early = evaluateReminders(input(at(6, 30), { exams: [thermo] }));
    expect(early.events.map((e) => e.level)).toEqual(["ambient"]);
    expect(presentEvents(early.events, { context: "today" }).show).toEqual([]);

    const ev = evaluateReminders(input(at(7, 30), { exams: [thermo] }));
    expect(ev.events).toHaveLength(1);
    expect(ev.events[0]).toMatchObject({ level: "interrupt", key: "thermo:examday" });
  });

  it("an exam tomorrow does not interrupt today", () => {
    const tomorrow = exam({ startsAt: at(10, 0, 17) });
    // 09:30 today is 30 minutes before the 24h mark: no events at all
    expect(evaluateReminders(input(at(9, 30), { exams: [tomorrow] })).events).toEqual([]);
    // later in the day only the ambient 24h event exists, never an interrupt
    const later = evaluateReminders(input(at(20), { exams: [tomorrow] }));
    expect(later.events.every((e) => e.level === "ambient")).toBe(true);
  });

  it("ended / archived exams are ignored", () => {
    expect(evaluateReminders(input(at(7, 30), { exams: [{ ...thermo, status: "archived" }] })).targets).toEqual([]);
    expect(evaluateReminders(input(at(15), { exams: [thermo] })).targets).toEqual([]);
  });
});

describe("custom alarms", () => {
  const alarm: Reminder = {
    id: "alarm1",
    sourceType: "custom",
    sourceId: "alarm1",
    offsetsMin: [0],
    channel: "in_app",
    title: "Leave for library",
    at: at(15),
  };

  it("appears as a future target, then rings (interrupt) for a short window", () => {
    const before = evaluateReminders(input(at(14, 50), { reminders: [alarm] }));
    expect(before.targets.map((t) => t.title)).toEqual(["Leave for library"]);
    expect(before.events).toEqual([]);

    const ringing = evaluateReminders(input(at(15, 1), { reminders: [alarm] }));
    expect(ringing.events[0]).toMatchObject({ key: "alarm1:ring", level: "interrupt" });

    expect(evaluateReminders(input(at(15, 20), { reminders: [alarm] })).events).toEqual([]);
  });
});

describe("nextUp & pulse", () => {
  it("picks the soonest future item across kinds and reports ring fraction", () => {
    const ev = evaluateReminders(
      input(at(12, 0), {
        occurrences: [occ({ start: at(12, 30), end: at(13, 30) })],
        deadlines: [deadline({ dueAt: at(18) })],
        exams: [exam({ startsAt: at(9, 0, 18) })],
      }),
    );
    expect(ev.targets.map((t) => t.kind)).toEqual(["class", "deadline", "exam"]);
    expect(ev.nextUp?.kind).toBe("class");
    expect(pulseState(ev.nextUp, at(12, 0))).toEqual({ minutesUntil: 30, ringFraction: 0.5 });
    expect(pulseState(ev.nextUp, at(11, 0))?.ringFraction).toBe(1);
    expect(pulseState(ev.nextUp, at(12, 31))?.minutesUntil).toBe(0);
    expect(pulseState(undefined, at(12))).toBeUndefined();
  });
});

describe("presentEvents — context caps and focus queue (§B4)", () => {
  const final = evaluateReminders(input(at(17, 40), { deadlines: [deadline({ dueAt: at(18) })] })).events;
  const examday = evaluateReminders(input(at(7, 30), { exams: [exam({ startsAt: at(14) })] })).events;
  const classNudge = (minsAway: number) =>
    evaluateReminders(
      input(at(9) - minsAway * MIN, { occurrences: [occ({ id: "c", start: at(9), end: at(10) })] }),
    ).events;

  it("Today allows interrupts", () => {
    const { show } = presentEvents(final, { context: "today" });
    expect(show[0]).toMatchObject({ presentedLevel: "interrupt", downgraded: false });
  });

  it("Subjects / Schedule soften interrupts to nudges", () => {
    for (const context of ["subjects", "schedule"] as const) {
      const { show } = presentEvents(final, { context });
      expect(show[0]).toMatchObject({ presentedLevel: "nudge", downgraded: true });
    }
  });

  it("Study keeps interrupts only for exam-day and custom alarms", () => {
    expect(presentEvents(examday, { context: "study" }).show[0]).toMatchObject({
      presentedLevel: "interrupt",
      downgraded: false,
    });
    expect(presentEvents(final, { context: "study" }).show[0]).toMatchObject({
      presentedLevel: "nudge",
      downgraded: true,
    });
    const alarm = evaluateReminders(
      input(at(15, 1), {
        reminders: [
          { id: "a", sourceType: "custom", sourceId: "a", offsetsMin: [0], channel: "in_app", at: at(15), title: "x" },
        ],
      }),
    ).events;
    expect(presentEvents(alarm, { context: "study" }).show[0].presentedLevel).toBe("interrupt");
  });

  it("a running focus block queues nudges, unless a class is about to start", () => {
    const farClass = classNudge(9);
    expect(presentEvents(farClass, { context: "study", focusActive: true }).queued).toHaveLength(1);
    expect(presentEvents(farClass, { context: "study", focusActive: true }).show).toEqual([]);

    const imminent = classNudge(4);
    expect(presentEvents(imminent, { context: "study", focusActive: true }).show).toHaveLength(1);

    // downgraded deadline interrupt is queued too during focus
    const q = presentEvents(final, { context: "study", focusActive: true });
    expect(q.show).toEqual([]);
    expect(q.queued[0].downgraded).toBe(true);

    // exam-day interrupt still breaks through
    expect(presentEvents(examday, { context: "study", focusActive: true }).show).toHaveLength(1);
  });
});

describe("urgency helpers (§G1, §C)", () => {
  const now = at(12);
  const DAY = 24 * 60 * MIN;
  it("maps time-to-go onto calm / near / now", () => {
    expect(urgencyFor(now + 10 * DAY, now)).toBe("calm");
    expect(urgencyFor(now + 7 * DAY, now)).toBe("near");
    expect(urgencyFor(now + 2 * DAY, now)).toBe("near");
    expect(urgencyFor(now + DAY, now)).toBe("now");
    expect(urgencyFor(now + 3600_000, now)).toBe("now");
  });
  it("sizes Exam Rail cards by proximity", () => {
    expect(examRailSize(now + 3 * DAY, now)).toBe("large");
    expect(examRailSize(now + 20 * DAY, now)).toBe("compact");
    expect(examRailSize(now + 45 * DAY, now)).toBe("collapsed");
  });
});
