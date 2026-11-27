import { format, isSameDay } from "date-fns";
import type { Deadline, ID, Subject } from "@/lib/db/types";
import { formatClock } from "@/lib/schedule/format";
import type { Occurrence } from "@/lib/schedule/recurrence";
import type { Evaluation, PresentedEvent, ReminderEvent, TargetKind } from "@/lib/schedule/reminders";

/**
 * The Pulse inbox (docs/v3 §6.1, §6.7, A7): the reminder engine's output as a short list of
 * sections, for the bell's popover and the `/pulse` page. Pure and built only from what the
 * engine already knows, so nothing here is invented: an empty section is simply left out.
 *
 *   now      what needs you at this moment: the class in progress, reminders that have come due,
 *            deadlines already past
 *   held     nudges kept back while a focus block runs
 *   later    what is still to come today and has no reminder yet
 *   earlier  today's classes that are over (the page only)
 */
export type InboxSection = "now" | "held" | "later" | "earlier";
export type InboxTone = "now" | "near" | "calm";

export interface InboxItem {
  /** stable across renders: the reminder's key, or the target's id */
  id: string;
  section: InboxSection;
  kind: TargetKind;
  title: string;
  subjectId?: ID;
  subject?: string;
  /** the moment it concerns (a start, a due time) */
  at: number;
  /** the static part of the line: "In class until 10:30", "Due 14:00" */
  text: string;
  detail?: string;
  tone: InboxTone;
  /** set when the item can be acted on as a reminder (snooze, skip, done) */
  event?: PresentedEvent | ReminderEvent;
  /** a deadline that can be ticked off */
  deadlineId?: ID;
  /** show the live countdown beside the text */
  countdown: boolean;
}

export interface Inbox {
  sections: Array<{ section: InboxSection; label: string; items: InboxItem[] }>;
  total: number;
}

export const SECTION_LABEL: Record<InboxSection, string> = {
  now: "Now",
  held: "Held during focus",
  later: "Later today",
  earlier: "Earlier",
};

/** "14:00" today, "Tue 14:00" on another day. */
export function whenLabel(at: number, now: number): string {
  return isSameDay(at, now) ? formatClock(at) : `${format(at, "EEE")} ${formatClock(at)}`;
}

const VERB: Record<TargetKind, string> = { class: "Starts", exam: "Exam", deadline: "Due", custom: "At" };

export interface InboxInput {
  now: number;
  evaluation: Evaluation;
  /** held back by a running focus block (already excluded from `show`) */
  queued: PresentedEvent[];
  /** today's classes, so the ones already over can be listed */
  occurrences: Occurrence[];
  subjects: Record<ID, Pick<Subject, "name">>;
}

export function buildInbox(i: InboxInput): Inbox {
  const { now, evaluation, queued } = i;
  const nameOf = (id?: ID) => (id ? i.subjects[id]?.name : undefined);
  const heldKeys = new Set(queued.map((e) => e.key));
  const now_: InboxItem[] = [];
  const held: InboxItem[] = [];
  const later: InboxItem[] = [];
  const earlier: InboxItem[] = [];

  const fromEvent = (e: ReminderEvent | PresentedEvent, section: InboxSection): InboxItem => {
    const t = e.target;
    return {
      id: e.key,
      section,
      kind: t.kind,
      title: t.title,
      subjectId: t.subjectId,
      subject: t.kind === "class" ? undefined : nameOf(t.subjectId),
      at: t.at,
      text: `${VERB[t.kind]} ${whenLabel(t.at, now)}`,
      detail: t.detail,
      tone: e.level === "interrupt" ? "now" : e.level === "nudge" ? "near" : "calm",
      event: e,
      deadlineId: t.kind === "deadline" ? t.id : undefined,
      countdown: true,
    };
  };

  const cur = evaluation.current;
  if (cur?.endAt && cur.endAt > now) {
    now_.push({
      id: `current:${cur.id}`,
      section: "now",
      kind: "class",
      title: cur.title,
      subjectId: cur.subjectId,
      at: cur.at,
      text: `In class until ${formatClock(cur.endAt)}`,
      detail: cur.detail,
      tone: "calm",
      countdown: false,
    });
  }

  for (const e of evaluation.events) (heldKeys.has(e.key) ? held : now_).push(fromEvent(e, heldKeys.has(e.key) ? "held" : "now"));

  const overdue: Deadline[] = [...evaluation.overdue].sort((a, b) => a.dueAt - b.dueAt);
  for (const d of overdue) {
    now_.push({
      id: `overdue:${d.id}`,
      section: "now",
      kind: "deadline",
      title: d.title,
      subjectId: d.subjectId,
      subject: nameOf(d.subjectId),
      at: d.dueAt,
      text: `Was due ${whenLabel(d.dueAt, now)}`,
      tone: "now",
      deadlineId: d.id,
      countdown: false,
    });
  }

  const withEvent = new Set(evaluation.events.map((e) => e.target.id));
  for (const t of evaluation.targets) {
    if (!isSameDay(t.at, now) || withEvent.has(t.id)) continue;
    later.push({
      id: `later:${t.id}`,
      section: "later",
      kind: t.kind,
      title: t.title,
      subjectId: t.subjectId,
      subject: t.kind === "class" ? undefined : nameOf(t.subjectId),
      at: t.at,
      text: `${VERB[t.kind]} ${formatClock(t.at)}`,
      detail: t.detail,
      tone: "calm",
      deadlineId: t.kind === "deadline" ? t.id : undefined,
      countdown: true,
    });
  }

  for (const o of [...i.occurrences].sort((a, b) => b.end - a.end)) {
    if (o.end > now || o.status === "cancelled" || !isSameDay(o.start, now)) continue;
    earlier.push({
      id: `earlier:${o.id}`,
      section: "earlier",
      kind: "class",
      title: nameOf(o.subjectId) ?? "Class",
      subjectId: o.subjectId,
      at: o.start,
      text: `Ended ${formatClock(o.end)}`,
      detail: o.room,
      tone: "calm",
      countdown: false,
    });
  }

  const sections = (
    [
      ["now", now_],
      ["held", held],
      ["later", later],
      ["earlier", earlier],
    ] as const
  )
    .filter(([, items]) => items.length > 0)
    .map(([section, items]) => ({ section, label: SECTION_LABEL[section], items }));
  return { sections, total: sections.reduce((n, s) => n + s.items.length, 0) };
}

/** The ids of what needs a look: the items in "Now" and "Held". */
export function attentionIds(inbox: Inbox): string[] {
  return inbox.sections.filter((s) => s.section === "now" || s.section === "held").flatMap((s) => s.items.map((i) => i.id));
}

/**
 * How many items need a look and have not been seen: those in "Now" or "Held" whose id is not in
 * `seen`. Opening the inbox (the popover or the page) marks everything in it as seen, and an item
 * that is new afterwards (a reminder that comes due, a deadline added) counts again.
 */
export function unseenCount(inbox: Inbox, seen: readonly string[]): number {
  const have = new Set(seen);
  return attentionIds(inbox).filter((id) => !have.has(id)).length;
}

/** The popover shows the first few; the page shows all. */
export function trimInbox(inbox: Inbox, limit: number): Inbox {
  let left = limit;
  const sections: Inbox["sections"] = [];
  for (const s of inbox.sections) {
    if (s.section === "earlier") continue;
    if (left <= 0) break;
    const items = s.items.slice(0, left);
    left -= items.length;
    sections.push({ ...s, items });
  }
  return { sections, total: sections.reduce((n, s) => n + s.items.length, 0) };
}
