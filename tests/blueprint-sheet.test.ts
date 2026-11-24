import { describe, expect, it } from "vitest";
import { DESKTOP, PHONE, SHEETS, overlaps, sheetProblems } from "@/components/landing/blueprint/sheet-config";

describe("the Blueprint's drawing", () => {
  it("each sheet's layout is sound: on the grid, inside the sheet, nothing overlapping", () => {
    expect(sheetProblems(DESKTOP)).toEqual([]);
    expect(sheetProblems(PHONE)).toEqual([]);
  });

  it("draws the dashboard's own parts: header, dial, exam card, ribbon and four register rows on desktop", () => {
    const kinds = DESKTOP.blocks.map((b) => b.kind);
    expect(kinds.filter((k) => k === "row")).toHaveLength(4);
    for (const k of ["header", "dial", "exam", "ribbon"] as const) expect(kinds).toContain(k);
  });

  it("the phone is a vertical sheet with a 6 / 30 grid and at most three annotations", () => {
    expect(PHONE.h).toBeGreaterThan(PHONE.w);
    expect([PHONE.minor, PHONE.major]).toEqual([6, 30]);
    expect([DESKTOP.minor, DESKTOP.major]).toEqual([8, 40]);
    expect(PHONE.blocks.filter((b) => b.note).length).toBeLessThanOrEqual(3);
  });

  it("the dial is a circle in a square box", () => {
    for (const s of Object.values(SHEETS)) {
      const d = s.blocks.find((b) => b.kind === "dial")!;
      expect(d.round).toBe("circle");
      expect(d.w).toBe(d.h);
    }
  });

  it("the overlap test counts shared area, not touching edges", () => {
    const a = { id: "a", kind: "row", x: 0, y: 0, w: 10, h: 10, round: 0 } as const;
    expect(overlaps(a, { ...a, id: "b", x: 10 })).toBe(false);
    expect(overlaps(a, { ...a, id: "c", x: 9 })).toBe(true);
  });

  it("catches a broken layout", () => {
    const bad = { ...DESKTOP, blocks: [...DESKTOP.blocks, { id: "x", kind: "row" as const, x: 4, y: 88, w: 100, h: 64, round: 4 }] };
    expect(sheetProblems(bad).length).toBeGreaterThan(0);
  });
});
