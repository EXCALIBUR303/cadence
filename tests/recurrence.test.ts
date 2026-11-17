import { describe, expect, it } from "vitest";
import type { SlotException, TimetableSlot } from "@/lib/db/types";
import { expandOccurrences, weekTypeFor } from "@/lib/schedule/recurrence";

// Nov 2 2026 is a Monday. Semester: Nov 2 – Dec 18.
const base = {
  startDate: "2026-11-02",
  endDate: "2026-12-18",
  weekRotation: "none" as const,
  firstWeekType: "A" as const,
  holidays: [] as string[],
};

let n = 0;
function slot(p: Partial<TimetableSlot> & Pick<TimetableSlot, "dayOfWeek" | "start" | "end">): TimetableSlot {
  return {
    id: p.id ?? `slot${++n}`,
    semesterId: "sem",
    subjectId: p.subjectId ?? "dsa",
    kind: "lecture",
    weekFilter: "all",
    ...p,
  };
}
const ex = (p: Partial<SlotException> & Pick<SlotException, "slotId" | "date" | "type">): SlotException => ({
  id: `ex${++n}`,
  ...p,
});

const d = (y: number, m: number, day: number, h = 0, min = 0) => new Date(y, m - 1, day, h, min);
const dates = (occ: { date: string }[]) => occ.map((o) => o.date);

describe("expandOccurrences — weekly basics", () => {
  const monday = slot({ id: "mon", dayOfWeek: 1, start: "09:00", end: "10:00", room: "204" });

  it("repeats a weekly slot across the range with correct times", () => {
    const occ = expandOccurrences({
      slots: [monday],
      exceptions: [],
      semester: base,
      from: d(2026, 11, 16),
      to: d(2026, 12, 1),
    });
    expect(dates(occ)).toEqual(["2026-11-16", "2026-11-23", "2026-11-30"]);
    expect(occ[0].start).toBe(d(2026, 11, 16, 9, 0).getTime());
    expect(occ[0].end).toBe(d(2026, 11, 16, 10, 0).getTime());
    expect(occ[0]).toMatchObject({ id: "mon@2026-11-16", room: "204", status: "scheduled", subjectId: "dsa" });
  });

  it("returns nothing outside the semester", () => {
    const run = (from: Date, to: Date) =>
      expandOccurrences({ slots: [monday], exceptions: [], semester: base, from, to });
    expect(run(d(2026, 10, 19), d(2026, 11, 2))).toEqual([]); // before start
    expect(run(d(2026, 12, 21), d(2027, 1, 5))).toEqual([]); // after end
    expect(dates(run(d(2026, 11, 2), d(2026, 11, 3)))).toEqual(["2026-11-02"]); // first day included
    expect(dates(run(d(2026, 12, 14), d(2026, 12, 15)))).toEqual(["2026-12-14"]); // Dec 14 is a Monday <= end
  });

  it("includes occurrences that merely overlap the range, excludes ones that end at its start", () => {
    const run = (from: Date, to: Date) =>
      expandOccurrences({ slots: [monday], exceptions: [], semester: base, from, to });
    expect(run(d(2026, 11, 16, 9, 30), d(2026, 11, 16, 9, 45))).toHaveLength(1);
    expect(run(d(2026, 11, 16, 10, 0), d(2026, 11, 16, 11, 0))).toHaveLength(0);
    expect(run(d(2026, 11, 16, 8, 0), d(2026, 11, 16, 9, 0))).toHaveLength(0);
  });

  it("sorts multiple slots by start time and returns [] for an empty range", () => {
    const a = slot({ id: "a", dayOfWeek: 1, start: "14:00", end: "15:00" });
    const b = slot({ id: "b", dayOfWeek: 1, start: "08:00", end: "09:00" });
    const occ = expandOccurrences({
      slots: [a, b],
      exceptions: [],
      semester: base,
      from: d(2026, 11, 16),
      to: d(2026, 11, 17),
    });
    expect(occ.map((o) => o.slotId)).toEqual(["b", "a"]);
    expect(
      expandOccurrences({ slots: [a], exceptions: [], semester: base, from: d(2026, 11, 17), to: d(2026, 11, 16) }),
    ).toEqual([]);
  });
});

describe("expandOccurrences — holidays", () => {
  it("drops regular classes on holiday dates", () => {
    const monday = slot({ dayOfWeek: 1, start: "09:00", end: "10:00" });
    const occ = expandOccurrences({
      slots: [monday],
      exceptions: [],
      semester: { ...base, holidays: ["2026-11-23"] },
      from: d(2026, 11, 16),
      to: d(2026, 12, 1),
    });
    expect(dates(occ)).toEqual(["2026-11-16", "2026-11-30"]);
  });
});

describe("expandOccurrences — A/B week rotation", () => {
  const ab = { ...base, weekRotation: "AB" as const };
  const sa = slot({ id: "labA", dayOfWeek: 3, start: "14:00", end: "17:00", weekFilter: "A", kind: "lab" });
  const sb = slot({ id: "labB", dayOfWeek: 3, start: "14:00", end: "17:00", weekFilter: "B", kind: "lab" });
  const all = slot({ id: "lec", dayOfWeek: 3, start: "09:00", end: "10:00" });
  const range = { from: d(2026, 11, 2), to: d(2026, 12, 1) }; // Wednesdays: 4, 11, 18, 25

  it("weekTypeFor alternates from the semester's first week", () => {
    expect(weekTypeFor(d(2026, 11, 2), base)).toBe("A");
    expect(weekTypeFor(d(2026, 11, 8), base)).toBe("A"); // Sunday still in the Mon-start week
    expect(weekTypeFor(d(2026, 11, 9), base)).toBe("B");
    expect(weekTypeFor(d(2026, 11, 16), base)).toBe("A");
    expect(weekTypeFor(d(2026, 11, 2), { ...base, firstWeekType: "B" })).toBe("B");
    expect(weekTypeFor(d(2026, 11, 9), { ...base, firstWeekType: "B" })).toBe("A");
  });

  it("a semester starting mid-week still treats that Monday-week as the first week", () => {
    const wed = { startDate: "2026-11-04", firstWeekType: "A" as const };
    expect(weekTypeFor(d(2026, 11, 4), wed)).toBe("A");
    expect(weekTypeFor(d(2026, 11, 9), wed)).toBe("B");
  });

  it("only schedules A/B slots in their own weeks; 'all' slots run every week", () => {
    const occ = expandOccurrences({ slots: [sa, sb, all], exceptions: [], semester: ab, ...range });
    expect(dates(occ.filter((o) => o.slotId === "labA"))).toEqual(["2026-11-04", "2026-11-18"]);
    expect(dates(occ.filter((o) => o.slotId === "labB"))).toEqual(["2026-11-11", "2026-11-25"]);
    expect(occ.filter((o) => o.slotId === "lec")).toHaveLength(4);
  });

  it("flips when firstWeekType is B", () => {
    const occ = expandOccurrences({
      slots: [sa],
      exceptions: [],
      semester: { ...ab, firstWeekType: "B" },
      ...range,
    });
    expect(dates(occ)).toEqual(["2026-11-11", "2026-11-25"]);
  });

  it("ignores week filters when rotation is 'none'", () => {
    const occ = expandOccurrences({ slots: [sa, sb], exceptions: [], semester: base, ...range });
    expect(occ).toHaveLength(8);
  });
});

describe("expandOccurrences — exceptions", () => {
  const mon = slot({ id: "mon", dayOfWeek: 1, start: "09:00", end: "10:00", room: "204" });
  const range = { from: d(2026, 11, 16), to: d(2026, 12, 1) };

  it("a cancelled class disappears (and is marked when includeCancelled)", () => {
    const cancel = ex({ slotId: "mon", date: "2026-11-23", type: "cancelled" });
    const hidden = expandOccurrences({ slots: [mon], exceptions: [cancel], semester: base, ...range });
    expect(dates(hidden)).toEqual(["2026-11-16", "2026-11-30"]);

    const shown = expandOccurrences({
      slots: [mon],
      exceptions: [cancel],
      semester: base,
      includeCancelled: true,
      ...range,
    });
    expect(shown.find((o) => o.date === "2026-11-23")).toMatchObject({
      status: "cancelled",
      exceptionId: cancel.id,
    });
  });

  it("a moved class uses the new time/room for that date only", () => {
    const moved = ex({
      slotId: "mon",
      date: "2026-11-23",
      type: "moved",
      newStart: "11:30",
      newEnd: "12:30",
      room: "Lab 3",
    });
    const occ = expandOccurrences({ slots: [mon], exceptions: [moved], semester: base, ...range });
    const m = occ.find((o) => o.date === "2026-11-23")!;
    expect(m).toMatchObject({ status: "moved", room: "Lab 3" });
    expect(m.start).toBe(d(2026, 11, 23, 11, 30).getTime());
    expect(m.end).toBe(d(2026, 11, 23, 12, 30).getTime());
    const regular = occ.find((o) => o.date === "2026-11-16")!;
    expect(regular).toMatchObject({ status: "scheduled", room: "204" });
    expect(regular.start).toBe(d(2026, 11, 16, 9, 0).getTime());
  });

  it("an extra class adds a one-off occurrence, even on a holiday or a non-slot weekday", () => {
    const extra = ex({ slotId: "mon", date: "2026-11-21", type: "extra", newStart: "10:00", newEnd: "12:00" }); // Saturday
    const extraOnHoliday = ex({ slotId: "mon", date: "2026-11-23", type: "extra", newStart: "16:00", newEnd: "17:00" });
    const occ = expandOccurrences({
      slots: [mon],
      exceptions: [extra, extraOnHoliday],
      semester: { ...base, holidays: ["2026-11-23"] },
      ...range,
    });
    expect(dates(occ)).toEqual(["2026-11-16", "2026-11-21", "2026-11-23", "2026-11-30"]);
    const e = occ.find((o) => o.date === "2026-11-21")!;
    expect(e).toMatchObject({ status: "extra", subjectId: "dsa", id: `mon@2026-11-21+${extra.id}` });
    // the regular Monday class on the holiday is still suppressed; only the extra remains
    expect(occ.filter((o) => o.date === "2026-11-23").map((o) => o.status)).toEqual(["extra"]);
  });

  it("an extra whose slot no longer exists is ignored", () => {
    const orphan = ex({ slotId: "ghost", date: "2026-11-21", type: "extra", newStart: "10:00", newEnd: "11:00" });
    expect(expandOccurrences({ slots: [mon], exceptions: [orphan], semester: base, ...range })).toHaveLength(3);
  });
});
