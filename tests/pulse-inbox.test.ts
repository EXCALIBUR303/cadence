import { describe, expect, it } from "vitest";
import { attentionIds, buildInbox, trimInbox, unseenCount, whenLabel } from "@/lib/pulse/inbox";
import type { Deadline, Exam } from "@/lib/db/types";
import type { Occurrence } from "@/lib/schedule/recurrence";
import { evaluateReminders, presentEvents } from "@/lib/schedule/reminders";
import { DAY, HOUR, MINUTE } from "@/lib/schedule/time";

const NOW = new Date(2026, 10, 16, 12, 0).getTime();
const at = (h: number, m = 0) => new Date(2026, 10, 16, h, m).getTime();
const subjects = { ds: { name: "Data Structures" }, th: { name: "Thermodynamics" } };

const occ = (id: string, start: number, end: number, extra: Partial<Occurrence> = {}): Occurrence => ({
  id, slotId: id, subjectId: "ds", kind: "lecture", date: "2026-11-16", start, end, status: "regular", ...extra,
} as Occurrence);
const deadline = (id: string, dueAt: number, extra: Partial<Deadline> = {}): Deadline =>
  ({ id, title: `Lab ${id}`, subjectId: "th", dueAt, done: false, ...extra }) as Deadline;
const exam = (id: string, startsAt: number): Exam =>
  ({ id, title: "Midterm", subjectId: "th", startsAt, status: "upcoming" }) as Exam;

function inbox(o: { occurrences?: Occurrence[]; deadlines?: Deadline[]; exams?: Exam[]; focus?: boolean; now?: number }) {
  const now = o.now ?? NOW;
  const occurrences = o.occurrences ?? [];
  const evaluation = evaluateReminders({ now, occurrences, exams: o.exams ?? [], deadlines: o.deadlines ?? [], reminders: [], subjectNames: { ds: "Data Structures", th: "Thermodynamics" } });
  const { queued } = presentEvents(evaluation.events, { context: "today", focusActive: o.focus, delivered: [] });
  return buildInbox({ now, evaluation, queued, occurrences, subjects });
}
const ids = (i: ReturnType<typeof inbox>, s: string) => i.sections.find((x) => x.section === s)?.items.map((x) => x.title) ?? [];

describe("buildInbox", () => {
  it("is empty (no sections at all) with nothing scheduled", () => {
    const i = inbox({});
    expect(i.sections).toEqual([]);
    expect(i.total).toBe(0);
  });

  it("puts the class in progress, a due reminder and an overdue deadline under Now", () => {
    const i = inbox({
      occurrences: [occ("a", at(11), at(13))],
      deadlines: [deadline("1", at(12, 20)), deadline("0", at(9))],
    });
    expect(i.sections.map((s) => s.section)).toEqual(["now"]);
    const items = i.sections[0].items;
    expect(items[0]).toMatchObject({ title: "Data Structures", text: "In class until 13:00", countdown: false });
    expect(items.map((x) => x.title)).toContain("Lab 1");
    const overdue = items.find((x) => x.title === "Lab 0")!;
    expect(overdue).toMatchObject({ tone: "now", text: "Was due 09:00", deadlineId: "0" });
  });

  it("lists what is still to come today under Later today, not what is days away", () => {
    const i = inbox({
      occurrences: [occ("b", at(16), at(17))],
      deadlines: [deadline("far", NOW + 4 * DAY)],
    });
    expect(ids(i, "later")).toEqual(["Data Structures"]);
    expect(ids(i, "now")).toEqual([]);
  });

  it("moves a close class from Later to Now once its reminder is due", () => {
    const i = inbox({ occurrences: [occ("c", NOW + 8 * MINUTE, NOW + HOUR)] });
    expect(ids(i, "now")).toEqual(["Data Structures"]);
    expect(ids(i, "later")).toEqual([]);
  });

  it("holds nudges back during a focus block, in their own section", () => {
    const i = inbox({ deadlines: [deadline("2", NOW + 2 * HOUR)], focus: true });
    expect(ids(i, "held")).toEqual(["Lab 2"]);
    expect(ids(i, "now")).toEqual([]);
    expect(inbox({ deadlines: [deadline("2", NOW + 2 * HOUR)] }).sections.map((s) => s.section)).toEqual(["now"]);
  });

  it("lists today's finished classes under Earlier, newest first, and never a skipped one", () => {
    const i = inbox({
      occurrences: [occ("e1", at(8), at(9)), occ("e2", at(9, 30), at(10, 30)), occ("e3", at(10, 45), at(11, 45), { status: "cancelled" })],
    });
    expect(i.sections.map((s) => s.section)).toEqual(["earlier"]);
    expect(i.sections[0].items.map((x) => x.text)).toEqual(["Ended 10:30", "Ended 09:00"]);
  });

  it("names an exam with its subject and the day when it is not today", () => {
    const i = inbox({ exams: [exam("x", NOW + 20 * HOUR)] });
    const item = i.sections.flatMap((s) => s.items).find((x) => x.kind === "exam")!;
    expect(item.subject).toBe("Thermodynamics");
    expect(item.text).toMatch(/^Exam [A-Z][a-z]{2} \d\d:\d\d$/);
  });
});

describe("unseenCount and trimInbox", () => {
  const base = () => inbox({ occurrences: [occ("a", at(11), at(13))], deadlines: [deadline("0", at(9)), deadline("1", at(12, 20))] });

  it("counts the Now and Held items that are not in the seen list", () => {
    const i = base();
    const all = attentionIds(i);
    expect(all.length).toBe(3);
    expect(unseenCount(i, [])).toBe(3);
    expect(unseenCount(i, all)).toBe(0);
    expect(unseenCount(i, all.slice(1))).toBe(1);
  });

  it("counts an item that is new after the others were seen, however long ago its reminder window opened", () => {
    const seen = attentionIds(base());
    const withNew = inbox({ occurrences: [occ("a", at(11), at(13))], deadlines: [deadline("0", at(9)), deadline("1", at(12, 20)), deadline("2", NOW + 100 * MINUTE)] });
    expect(unseenCount(withNew, seen)).toBe(1);
  });

  it("does not count Later or Earlier", () => {
    const i = inbox({ occurrences: [occ("b", at(16), at(17)), occ("e", at(8), at(9))] });
    expect(unseenCount(i, [])).toBe(0);
    expect(attentionIds(i)).toEqual([]);
  });

  it("trims to the first few items and drops Earlier for the popover", () => {
    const i = inbox({ occurrences: [occ("a", at(11), at(13)), occ("e", at(8), at(9))], deadlines: [deadline("0", at(9)), deadline("1", at(12, 20))] });
    const t = trimInbox(i, 2);
    expect(t.total).toBe(2);
    expect(t.sections.map((s) => s.section)).not.toContain("earlier");
  });
});

describe("whenLabel", () => {
  it("shows the clock today and the weekday on another day", () => {
    expect(whenLabel(at(14), NOW)).toBe("14:00");
    expect(whenLabel(NOW + DAY + HOUR, NOW)).toBe("Tue 13:00");
  });
});
