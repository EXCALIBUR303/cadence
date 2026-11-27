import { describe, expect, it } from "vitest";
import { contextForPath } from "@/lib/reminders/context";
import {
  DELIVERED_KEY,
  loadDelivered,
  markDelivered,
  pruneDelivered,
  saveDelivered,
} from "@/lib/reminders/delivered";
import { formatClock, formatUntil, untilParts } from "@/lib/schedule/format";
import { DAY, HOUR, MINUTE } from "@/lib/schedule/time";
import { NAV, isActive } from "@/lib/shell";

const NOW = new Date(2026, 10, 16, 12, 0).getTime();

describe("untilParts / formatUntil", () => {
  const at = (ms: number) => NOW + ms;

  it("steps the unit down as the target approaches", () => {
    expect(formatUntil(at(5 * DAY + 3 * HOUR), NOW)).toBe("5d");
    expect(formatUntil(at(2 * DAY), NOW)).toBe("2d");
    expect(formatUntil(at(30 * HOUR), NOW)).toBe("30h");
    expect(formatUntil(at(7 * HOUR + 20 * MINUTE), NOW)).toBe("7h");
    expect(formatUntil(at(2 * HOUR + 15 * MINUTE), NOW)).toBe("2h 15m");
    expect(formatUntil(at(60 * MINUTE), NOW)).toBe("1h 0m");
    expect(formatUntil(at(14 * MINUTE), NOW)).toBe("14 min");
    expect(formatUntil(at(9 * MINUTE - 5000), NOW)).toBe("9 min"); // ceil of 8m55s
    expect(formatUntil(at(30_000), NOW)).toBe("now");
    expect(formatUntil(NOW - 5 * MINUTE, NOW)).toBe("now"); // past clamps to now
  });

  it("exposes parts for rolling numbers", () => {
    expect(untilParts(at(2 * HOUR + 15 * MINUTE), NOW)).toEqual({ value: 2, unit: "h", rest: 15, now: false });
    expect(untilParts(at(9 * HOUR), NOW)).toMatchObject({ value: 9, unit: "h", rest: undefined });
    expect(untilParts(at(3 * DAY), NOW)).toMatchObject({ value: 3, unit: "d" });
  });

  it("formats clock time with zero padding", () => {
    expect(formatClock(new Date(2026, 10, 16, 8, 5).getTime())).toBe("08:05");
  });
});

describe("delivered keys", () => {
  it("marks, prunes after two days, and keeps recent entries", () => {
    let m = markDelivered({}, ["a:10", "b:120"], NOW);
    expect(Object.keys(m).sort()).toEqual(["a:10", "b:120"]);
    m = markDelivered(m, ["c:0"], NOW + 3 * DAY);
    expect(Object.keys(m)).toEqual(["c:0"]);
    expect(pruneDelivered({ x: NOW }, NOW + DAY)).toEqual({ x: NOW });
  });

  it("round-trips through storage and shrugs off corrupt data", () => {
    const store = new Map<string, string>();
    const storage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
    };
    saveDelivered(storage, { "a:10": NOW });
    expect(loadDelivered(storage, NOW + HOUR)).toEqual({ "a:10": NOW });

    store.set(DELIVERED_KEY, "{not json");
    expect(loadDelivered(storage, NOW)).toEqual({});
    store.set(DELIVERED_KEY, JSON.stringify({ ok: NOW, bad: "yes", worse: null }));
    expect(loadDelivered(storage, NOW)).toEqual({ ok: NOW });
    expect(loadDelivered(undefined, NOW)).toEqual({});
  });

  it("saving never throws when storage is full or blocked", () => {
    const broken = {
      setItem: () => {
        throw new Error("QuotaExceededError");
      },
    };
    expect(() => saveDelivered(broken, { a: 1 })).not.toThrow();
    expect(() => saveDelivered(undefined, { a: 1 })).not.toThrow();
  });
});

describe("route → presentation context", () => {
  it("maps the three destinations and Study Mode", () => {
    expect(contextForPath("/today")).toBe("today");
    expect(contextForPath("/")).toBe("today");
    expect(contextForPath("/dev/pulse")).toBe("today");
    expect(contextForPath("/subjects")).toBe("subjects");
    expect(contextForPath("/subjects/abc")).toBe("subjects");
    expect(contextForPath("/subjects/abc/study/mat1")).toBe("study");
    expect(contextForPath("/subjects/abc/study")).toBe("study");
    expect(contextForPath("/schedule")).toBe("schedule");
    expect(contextForPath("/subjectsfoo")).toBe("today"); // not a prefix match on the word
  });
});

describe("nav", () => {
  it("has the four destinations (no sidebar tree)", () => {
    expect(NAV.map((n) => n.href)).toEqual(["/today", "/subjects", "/schedule", "/progress"]);
  });
  it("marks a destination active for itself and its children only", () => {
    expect(isActive("/subjects", "/subjects")).toBe(true);
    expect(isActive("/subjects/abc/study/x", "/subjects")).toBe(true);
    expect(isActive("/subjectsfoo", "/subjects")).toBe(false);
    expect(isActive("/today", "/subjects")).toBe(false);
  });
});
