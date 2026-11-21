import { isSameDay, startOfDay } from "date-fns";
import type {
  Deadline,
  EpochMs,
  Exam,
  ID,
  ISODate,
  Reminder,
  ReminderSourceType,
} from "@/lib/db/types";
import type { Occurrence } from "./recurrence";
import { HOUR, MINUTE } from "./time";

/**
 * Reminder engine — blueprint §B4. Pure: give it "now" and the data, get back
 * what to show. Persistence of "already delivered" lives with the caller
 * (a Set of event keys) so the same function drives the Pulse, tests and,
 * later, push notifications.
 */

/** ambient = visible in the Pulse only; nudge = auto-expands 6s; interrupt = centered sheet. */
export type ReminderLevel = "ambient" | "nudge" | "interrupt";
export type TargetKind = "class" | "exam" | "deadline" | "custom";
export type PresentationContext = "today" | "subjects" | "schedule" | "study";

export const DEFAULT_OFFSETS: Record<ReminderSourceType, number[]> = {
  slot: [10],
  exam: [1440, 120],
  deadline: [1440, 120],
  custom: [0],
};

export interface ReminderConfig {
  /** Local hour at which the "exam today" interrupt appears. */
  examDayHour: number;
  /** A not-done deadline this close (minutes) escalates to an interrupt. */
  deadlineFinalMin: number;
  /** Largest offset (minutes) that still produces an auto-nudge, per kind. */
  maxNudgeOffset: Record<Exclude<TargetKind, "custom">, number>;
  /** While a focus timer runs, a class this close (minutes) still breaks through. */
  focusBreakthroughMin: number;
}

export const DEFAULT_CONFIG: ReminderConfig = {
  examDayHour: 7,
  deadlineFinalMin: 30,
  maxNudgeOffset: { class: 60, deadline: 180, exam: 180 },
  focusBreakthroughMin: 5,
};

export interface ReminderTarget {
  /** class: occurrence id; others: the source's id */
  id: string;
  kind: TargetKind;
  sourceType: ReminderSourceType;
  /** What the Reminder record is keyed on (slot id for classes). */
  sourceId: ID;
  subjectId?: ID;
  title: string;
  at: EpochMs;
  endAt?: EpochMs;
  detail?: string;
  /** class targets: the calendar date of the occurrence (for "skip this class") */
  date?: ISODate;
  /**
   * What event keys are built from, when it differs from `id`. A moved class keeps its
   * occurrence id, but a reminder already delivered for its old time must not swallow the one
   * for its new time, so a moved class's keys carry its new start.
   */
  eventId?: string;
  /** class targets: "extra" for a one-off class, with the exception that makes it */
  status?: Occurrence["status"];
  exceptionId?: ID;
}

export interface ReminderEvent {
  /** Stable dedupe key: `${targetId}:${offset}` | `${targetId}:examday` | `${targetId}:final` */
  key: string;
  target: ReminderTarget;
  offsetMin: number;
  fireAt: EpochMs;
  minutesUntil: number;
  level: ReminderLevel;
}

export interface EvaluateInput {
  now: EpochMs;
  /** Occurrences covering at least now .. now+(a day or two). */
  occurrences: Occurrence[];
  exams: Exam[];
  deadlines: Deadline[];
  reminders: Reminder[];
  /** subjectId -> display name, used for class titles. */
  subjectNames?: Record<ID, string>;
  config?: Partial<ReminderConfig>;
}

export interface Evaluation {
  /** Future items, soonest first (the Pulse "glance" list). */
  targets: ReminderTarget[];
  /** The class happening right now, if any. */
  current?: ReminderTarget;
  /** The soonest future item (drives the Pulse capsule). */
  nextUp?: ReminderTarget;
  /** Not-done deadlines already past due. */
  overdue: Deadline[];
  /** Due reminder events, at most one per target (highest level wins). */
  events: ReminderEvent[];
}

const LEVEL_RANK: Record<ReminderLevel, number> = { ambient: 0, nudge: 1, interrupt: 2 };

/** How long a custom alarm keeps ringing after its time (so a closed-then-reopened tab still sees it). */
const CUSTOM_RING_WINDOW = 10 * MINUTE;

function levelForOffset(kind: TargetKind, offsetMin: number, cfg: ReminderConfig): ReminderLevel {
  if (kind === "custom") return "interrupt"; // user-configured alarms always interrupt
  return offsetMin <= cfg.maxNudgeOffset[kind] ? "nudge" : "ambient";
}

export function evaluateReminders(input: EvaluateInput): Evaluation {
  const { now, occurrences, exams, deadlines, reminders } = input;
  const cfg: ReminderConfig = {
    ...DEFAULT_CONFIG,
    ...input.config,
    maxNudgeOffset: { ...DEFAULT_CONFIG.maxNudgeOffset, ...input.config?.maxNudgeOffset },
  };
  const names = input.subjectNames ?? {};

  const bySource = new Map<string, Reminder>();
  for (const r of reminders) bySource.set(`${r.sourceType}:${r.sourceId}`, r);
  const reminderFor = (type: ReminderSourceType, id: ID) => bySource.get(`${type}:${id}`);

  const targets: ReminderTarget[] = [];
  let current: ReminderTarget | undefined;

  for (const o of occurrences) {
    if (o.status === "cancelled" || o.end <= now) continue;
    const t: ReminderTarget = {
      id: o.id,
      kind: "class",
      sourceType: "slot",
      sourceId: o.slotId,
      subjectId: o.subjectId,
      title: names[o.subjectId] ?? "Class",
      at: o.start,
      endAt: o.end,
      detail: o.room,
      date: o.date,
      eventId: o.status === "moved" ? `${o.id}~${o.start}` : undefined,
      status: o.status,
      exceptionId: o.exceptionId,
    };
    if (o.start <= now) current = current && current.at > t.at ? current : t;
    else targets.push(t);
  }

  for (const e of exams) {
    if (e.status !== "upcoming" || e.startsAt <= now) continue;
    targets.push({
      id: e.id,
      kind: "exam",
      sourceType: "exam",
      sourceId: e.id,
      subjectId: e.subjectId,
      title: e.title,
      at: e.startsAt,
      endAt: e.durationMin ? e.startsAt + e.durationMin * MINUTE : undefined,
      detail: e.venue,
    });
  }

  const overdue: Deadline[] = [];
  for (const d of deadlines) {
    if (d.done) continue;
    if (d.dueAt <= now) {
      overdue.push(d);
      continue;
    }
    targets.push({
      id: d.id,
      kind: "deadline",
      sourceType: "deadline",
      sourceId: d.id,
      subjectId: d.subjectId,
      title: d.title,
      at: d.dueAt,
    });
  }

  const ringing: Array<{ target: ReminderTarget; snoozed: boolean }> = [];
  for (const r of reminders) {
    if (r.sourceType !== "custom" || r.at === undefined) continue;
    const target: ReminderTarget = {
      id: r.id,
      kind: "custom",
      sourceType: "custom",
      sourceId: r.id,
      title: r.title ?? "Reminder",
      at: r.at,
    };
    if (r.at > now) targets.push(target);
    else if (now - r.at < CUSTOM_RING_WINDOW) {
      ringing.push({ target, snoozed: !!r.snoozedUntil && r.snoozedUntil > now });
    }
  }

  targets.sort((a, b) => a.at - b.at);

  // ---- events: one candidate per (target, offset) plus the two escalations
  const events: ReminderEvent[] = [];

  // A custom alarm whose time has arrived rings (interrupt) for a short window.
  for (const { target, snoozed } of ringing) {
    if (snoozed) continue;
    events.push({
      key: `${target.id}:ring`,
      target,
      offsetMin: 0,
      fireAt: target.at,
      minutesUntil: 0,
      level: "interrupt",
    });
  }
  for (const t of targets) {
    const rem = reminderFor(t.sourceType, t.sourceId);
    if (rem?.snoozedUntil && rem.snoozedUntil > now) continue;

    const minutesUntil = Math.ceil((t.at - now) / MINUTE);
    const candidates: ReminderEvent[] = [];

    for (const offset of rem?.offsetsMin ?? DEFAULT_OFFSETS[t.sourceType]) {
      const fireAt = t.at - offset * MINUTE;
      if (now < fireAt) continue;
      candidates.push({
        key: `${t.eventId ?? t.id}:${offset}`,
        target: t,
        offsetMin: offset,
        fireAt,
        minutesUntil,
        level: levelForOffset(t.kind, offset, cfg),
      });
    }

    if (t.kind === "exam" && isSameDay(now, t.at)) {
      const morning = startOfDay(now).getTime() + cfg.examDayHour * HOUR;
      const fireAt = Math.min(morning, t.at - HOUR);
      if (now >= fireAt) {
        candidates.push({
          key: `${t.id}:examday`,
          target: t,
          offsetMin: minutesUntil,
          fireAt,
          minutesUntil,
          level: "interrupt",
        });
      }
    }

    if (t.kind === "deadline" && minutesUntil <= cfg.deadlineFinalMin) {
      candidates.push({
        key: `${t.id}:final`,
        target: t,
        offsetMin: cfg.deadlineFinalMin,
        fireAt: t.at - cfg.deadlineFinalMin * MINUTE,
        minutesUntil,
        level: "interrupt",
      });
    }

    // Highest level wins; among equals the one closest to the target.
    candidates.sort(
      (a, b) => LEVEL_RANK[b.level] - LEVEL_RANK[a.level] || a.offsetMin - b.offsetMin,
    );
    if (candidates[0]) events.push(candidates[0]);
  }

  events.sort((a, b) => LEVEL_RANK[b.level] - LEVEL_RANK[a.level] || a.target.at - b.target.at);

  return { targets, current, nextUp: targets[0], overdue, events };
}

// --------------------------------------------------------------- presentation

export interface PresentedEvent extends ReminderEvent {
  presentedLevel: Exclude<ReminderLevel, "ambient">;
  /** True when an interrupt was softened to a nudge for this context. */
  downgraded: boolean;
}

export interface PresentInput {
  context: PresentationContext;
  /** A focus/Pomodoro block is running. */
  focusActive?: boolean;
  /** Event keys already shown (so a nudge fires once). */
  delivered?: Iterable<string>;
  config?: Partial<Pick<ReminderConfig, "focusBreakthroughMin">>;
}

/** Interrupts allowed per context (§B4): Today always; Study only exam-day + custom alarms. */
export function interruptAllowed(context: PresentationContext, event: ReminderEvent): boolean {
  if (context === "today") return true;
  if (context === "study") return event.key.endsWith(":examday") || event.target.kind === "custom";
  return false;
}

/**
 * Decide what to surface right now. Ambient events never auto-show (they live in
 * the Pulse). Nudges raised while a focus block runs are queued for the break,
 * unless a class is about to start.
 */
export function presentEvents(
  events: ReminderEvent[],
  input: PresentInput,
): { show: PresentedEvent[]; queued: PresentedEvent[] } {
  const delivered = new Set(input.delivered ?? []);
  const breakthrough = input.config?.focusBreakthroughMin ?? DEFAULT_CONFIG.focusBreakthroughMin;
  const show: PresentedEvent[] = [];
  const queued: PresentedEvent[] = [];

  for (const e of events) {
    if (e.level === "ambient" || delivered.has(e.key)) continue;

    let presentedLevel: PresentedEvent["presentedLevel"] = e.level;
    let downgraded = false;
    if (e.level === "interrupt" && !interruptAllowed(input.context, e)) {
      presentedLevel = "nudge";
      downgraded = true;
    }
    const p: PresentedEvent = { ...e, presentedLevel, downgraded };

    const holdForFocus =
      input.focusActive &&
      presentedLevel === "nudge" &&
      !(e.target.kind === "class" && e.minutesUntil <= breakthrough);
    (holdForFocus ? queued : show).push(p);
  }
  return { show, queued };
}

// ---------------------------------------------------------------- pulse state

export interface PulseState {
  /** Whole minutes until the next item (ceil). */
  minutesUntil: number;
  /** 1 = far away … 0 = now; the ring around the Pulse dot depletes over the last hour. */
  ringFraction: number;
}

export function pulseState(nextUp: ReminderTarget | undefined, now: EpochMs, windowMin = 60): PulseState | undefined {
  if (!nextUp) return undefined;
  const minutesUntil = Math.max(0, Math.ceil((nextUp.at - now) / MINUTE));
  return { minutesUntil, ringFraction: Math.min(1, minutesUntil / windowMin) };
}
