import { describe, expect, it } from "vitest";
import { angleOf, arc, point } from "@/lib/today/instrument-geometry";

const day = new Date(2026, 10, 21);
const at = (h: number, m = 0) => new Date(2026, 10, 21, h, m).getTime();

describe("the instrument's 24-hour ring", () => {
  it("puts noon at the top, 18 on the right, midnight at the bottom, 06 on the left", () => {
    const now = at(9);
    const pos = (h: number) => point(angleOf(at(h), now), 100).map((v) => Math.round(v));
    expect(pos(12)).toEqual([200, 100]);
    expect(pos(18)).toEqual([300, 200]);
    expect(pos(0)).toEqual([200, 300]);
    expect(pos(6)).toEqual([100, 200]);
    expect(day.getHours()).toBe(0);
  });
  it("draws arcs clockwise, with the large-arc flag past half a turn", () => {
    expect(arc(270, 360, 100)).toMatch(/ 0 0 1 /); // 06 → 12: a quarter
    expect(arc(90, 270, 100 /* 18 → 06 through midnight */)).toMatch(/ 0 0 1 /);
    expect(arc(80, 280, 100)).toMatch(/ 0 1 1 /); // a long night
    expect(arc(300, 60, 100)).toMatch(/ 0 0 1 /); // wraps past the top
  });
});
