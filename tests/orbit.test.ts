import { describe, expect, it } from "vitest";
import { ORBIT_IDS, angleOf, depthOf, frontIndex, nextIndex, orbitModules, ringPoint, rotationToFront, slotBase, wrap180, DEG_PER_SECOND } from "@/lib/landing/orbit";

describe("the ring", () => {
  it("turns once every 60 seconds", () => {
    expect(DEG_PER_SECOND).toBe(6);
  });

  it("puts module 0 at the front and the rest 72 degrees apart", () => {
    expect(slotBase(0)).toBe(90);
    expect([0, 1, 2, 3, 4].map((i) => slotBase(i) - slotBase(0))).toEqual([0, 72, 144, 216, 288]);
  });

  it("wraps angles into (-180, 180]", () => {
    expect(wrap180(190)).toBe(-170);
    expect(wrap180(-190)).toBe(170);
    expect(wrap180(360)).toBeCloseTo(0);
    expect(wrap180(180)).toBe(180);
  });

  it("places a module on the ring's plane: the front is towards the viewer (y positive)", () => {
    const p = ringPoint(90, 100);
    expect(p.x).toBeCloseTo(0);
    expect(p.y).toBeCloseTo(100);
    expect(ringPoint(0, 100).x).toBeCloseTo(100);
  });

  it("depth is 1 at the front and 0 at the back", () => {
    expect(depthOf(90)).toBeCloseTo(1);
    expect(depthOf(270)).toBeCloseTo(0);
    expect(depthOf(0)).toBeCloseTo(0.5);
  });

  it("the front module follows the rotation, and every module comes round", () => {
    expect(frontIndex(0)).toBe(0);
    for (let i = 0; i < 5; i++) expect(frontIndex(-i * 72)).toBe(i);
    expect(frontIndex(-30)).toBe(0); // nearer to 0 than to 1
    expect(frontIndex(-40)).toBe(1);
    expect(frontIndex(360)).toBe(0);
  });

  it("rotating to a module takes the short way round, never a full turn", () => {
    for (let from = -720; from <= 720; from += 37) {
      for (let i = 0; i < 5; i++) {
        const to = rotationToFront(i, from);
        expect(Math.abs(to - from)).toBeLessThanOrEqual(180);
        expect(frontIndex(to)).toBe(i);
        expect(wrap180(angleOf(i, to) - 90)).toBeCloseTo(0);
      }
    }
  });
});

describe("the keyboard", () => {
  it("arrows wrap around the ring, Home and End jump to the ends, other keys do nothing", () => {
    expect(nextIndex(0, "ArrowRight")).toBe(1);
    expect(nextIndex(4, "ArrowRight")).toBe(0);
    expect(nextIndex(0, "ArrowLeft")).toBe(4);
    expect(nextIndex(2, "Home")).toBe(0);
    expect(nextIndex(2, "End")).toBe(4);
    expect(nextIndex(2, "a")).toBeNull();
  });
});

describe("what each module says", () => {
  it("has the five modules in order", () => {
    expect(orbitModules({ returning: false }).map((m) => m.id)).toEqual([...ORBIT_IDS]);
  });

  it("a new visitor gets one sentence of explanation each, and every module leads to onboarding", () => {
    const m = orbitModules({ returning: false });
    for (const mod of m) {
      expect(mod.detail.length).toBeGreaterThan(20);
      expect(mod.detail).not.toMatch(/\d/); // no invented numbers
      expect(mod.href).toBe("/onboarding");
    }
  });

  it("a returning visitor sees their own numbers", () => {
    const m = orbitModules({
      returning: true,
      study: { title: "Unit 4.pdf", page: 37, href: "/subjects/s1/study/m1" },
      subjects: { count: 8, best: { name: "Thermodynamics", pct: 66.7 } },
      nextClass: { title: "Linear Algebra", day: "Tue", time: "14:00" },
      nextExam: { title: "Thermodynamics exam", daysLeft: 3 },
      elapsedPct: 41.6,
    });
    expect(m[0]).toMatchObject({ headline: "Unit 4.pdf", detail: "Back to page 37", href: "/subjects/s1/study/m1" });
    expect(m[1]).toMatchObject({ headline: "8 subjects", detail: "Best: Thermodynamics, 67% revised", href: "/subjects" });
    expect(m[2]).toMatchObject({ headline: "Linear Algebra", detail: "Next class: Tue 14:00", href: "/schedule" });
    expect(m[3]).toMatchObject({ headline: "Thermodynamics exam", detail: "Exam in 3 days" });
    expect(m[4]).toMatchObject({ headline: "42% of the semester" });
  });

  it("a returning visitor with nothing yet is told so, not given numbers", () => {
    const m = orbitModules({ returning: true });
    expect(m[0].headline).toBe("Pick a PDF");
    expect(m[2].headline).toBe("No classes this week");
    expect(m[3].headline).toBe("No exam yet");
  });

  it("words the exam's day count", () => {
    const at = (n: number) => orbitModules({ returning: true, nextExam: { title: "E", daysLeft: n } })[3].detail;
    expect(at(0)).toBe("Exam today");
    expect(at(1)).toBe("Exam tomorrow");
    expect(at(12)).toBe("Exam in 12 days");
  });
});
