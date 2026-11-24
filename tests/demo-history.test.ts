import { describe, expect, it } from "vitest";
import { consistency, weeklyActivity } from "@/lib/analytics";
import { buildStudyHistory } from "@/lib/dev/demo-history";

const NOON = new Date(2026, 10, 24, 12).getTime();
const ids = ["m1", "m2", "m3"];

describe("the dev study history", () => {
  const h = buildStudyHistory({ noon: NOON, days: 28, materialIds: ids });

  it("is deterministic: the same inputs give the same rows", () => {
    expect(buildStudyHistory({ noon: NOON, days: 28, materialIds: ids })).toEqual(h);
  });

  it("makes sessions and focus blocks over the last 28 days, none in the future, all finished", () => {
    expect(h.sessions.length).toBeGreaterThan(20);
    expect(h.focus.length).toBeGreaterThan(5);
    for (const s of h.sessions) {
      expect(s.endedAt).toBeDefined();
      expect(s.endedAt! > s.startedAt).toBe(true);
      expect(s.endedAt!).toBeLessThanOrEqual(NOON);
      expect(ids).toContain(s.materialId);
    }
    for (const f of h.focus) {
      expect(f.endedAt).toBeLessThanOrEqual(NOON);
      expect(f.completed).toBe(f.minutes === 25);
    }
    expect(new Set(h.sessions.map((s) => s.id)).size).toBe(h.sessions.length);
  });

  it("gives the charts something to show: studied days and some empty ones, and a streak into today", () => {
    const w = weeklyActivity(h.sessions, NOON, 28);
    expect(w.filter((d) => d.minutes > 0).length).toBeGreaterThan(14);
    expect(w.filter((d) => d.minutes === 0).length).toBeGreaterThan(2);
    const c = consistency(h.sessions, NOON, 12);
    expect(c.activeDays).toBeGreaterThan(14);
    expect(c.longestStreak).toBeGreaterThan(2);
  });

  it("makes nothing without materials or days", () => {
    expect(buildStudyHistory({ noon: NOON, days: 28, materialIds: [] })).toEqual({ sessions: [], focus: [] });
    expect(buildStudyHistory({ noon: NOON, days: 0, materialIds: ids })).toEqual({ sessions: [], focus: [] });
  });
});
