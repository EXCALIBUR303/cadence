import { differenceInCalendarDays } from "date-fns";
import { describe, expect, it } from "vitest";
import { routeMove } from "@/lib/route-motion";
import { skyCore } from "@/lib/theme/sky-core";
import { DEMO_SUBJECTS, DEMO_WEEK, WEEK_FROM, WEEK_TO, demoExams, demoToday } from "@/lib/welcome/demo";
import { DOT, dotGlow } from "@/lib/welcome/dot-glow";
import { SCRUB_STEP_MS, skyScrub, stopAt } from "@/lib/welcome/sky-scrub";

const NOW = new Date(2026, 10, 21, 15, 20).getTime(); // a Saturday afternoon, local time

describe("the landing page's sample semester", () => {
  it("today's classes sit on the visitor's own day, in order, without overlapping", () => {
    const { classes, pins, exam } = demoToday(NOW);
    expect(classes).toHaveLength(4);
    for (const c of classes) {
      expect(new Date(c.start).toDateString()).toBe(new Date(NOW).toDateString());
      expect(c.end).toBeGreaterThan(c.start);
    }
    for (let i = 1; i < classes.length; i++) expect(classes[i].start).toBeGreaterThanOrEqual(classes[i - 1].end);
    expect(new Date(pins[0].at).getHours()).toBe(21);
    expect(differenceInCalendarDays(exam.at, NOW)).toBe(12);
  });

  it("exams are 12, 19 and 26 calendar days out, with sensible coverage", () => {
    const exams = demoExams(NOW);
    expect(exams.map((e) => differenceInCalendarDays(e.at, NOW))).toEqual([12, 19, 26]);
    for (const e of exams) expect(e.revised).toBeLessThanOrEqual(e.units);
  });

  it("the week fits Monday–Friday, 08–18, with no two classes at once on a day", () => {
    for (const b of DEMO_WEEK) {
      expect(b.day).toBeGreaterThanOrEqual(0);
      expect(b.day).toBeLessThanOrEqual(4);
      expect(b.start).toBeGreaterThanOrEqual(WEEK_FROM);
      expect(b.end).toBeLessThanOrEqual(WEEK_TO);
      // an hour is ~28 px on a phone: nothing shorter than 90 minutes would hold a label
      expect(b.end - b.start, `${b.subject.name}`).toBeGreaterThanOrEqual(b.subject.short.length > 3 ? 1.5 : 1);
    }
    for (let d = 0; d < 5; d++) {
      const day = DEMO_WEEK.filter((b) => b.day === d).sort((a, b) => a.start - b.start);
      for (let i = 1; i < day.length; i++) expect(day[i].start).toBeGreaterThanOrEqual(day[i - 1].end);
    }
    expect(new Set(DEMO_SUBJECTS.map((s) => s.code)).size).toBe(DEMO_SUBJECTS.length);
  });
});

describe("the sky scrub", () => {
  const scrub = skyScrub(NOW);
  const { times } = skyCore(NOW, null, null);

  it("runs from before dawn to after dusk, in 5-minute steps", () => {
    expect(scrub.from).toBeLessThan(times.dawn);
    expect(scrub.to).toBeGreaterThan(times.dusk);
    for (let i = 1; i < scrub.stops.length; i++) expect(scrub.stops[i].t - scrub.stops[i - 1].t).toBe(SCRUB_STEP_MS);
  });

  it("passes through both families, and each stop is the Auto theme's own colours", () => {
    expect(scrub.stops.some((s) => s.dark)).toBe(true);
    expect(scrub.stops.some((s) => !s.dark)).toBe(true);
    const mid = stopAt(scrub, 0.5);
    expect(mid.vars).toEqual(skyCore(mid.t, null, null).vars);
  });

  it("maps scroll progress to a stop, clamped", () => {
    expect(stopAt(scrub, -1)).toBe(scrub.stops[0]);
    expect(stopAt(scrub, 0)).toBe(scrub.stops[0]);
    expect(stopAt(scrub, 1)).toBe(scrub.stops[scrub.stops.length - 1]);
    expect(stopAt(scrub, 2)).toBe(scrub.stops[scrub.stops.length - 1]);
    expect(stopAt(scrub, 1).dark).toBe(true); // it ends at night
  });
});

describe("the dot field's glow", () => {
  it("only touches dots within reach, brightest and largest at the pointer", () => {
    expect(dotGlow(DOT.reach, 1)).toBeNull();
    expect(dotGlow(10, 0)).toBeNull();
    expect(dotGlow(0, 1)).toEqual({ alpha: DOT.maxAlpha, r: DOT.maxR });
    const near = dotGlow(20, 1)!;
    const far = dotGlow(100, 1)!;
    expect(near.alpha).toBeGreaterThan(far.alpha);
    expect(near.r).toBeGreaterThan(far.r);
    expect(far.alpha).toBeGreaterThan(DOT.alpha);
  });

  it("fades with the pointer's stillness", () => {
    expect(dotGlow(0, 0.5)!.alpha).toBeLessThan(dotGlow(0, 1)!.alpha);
  });
});

describe("route moves around the landing page", () => {
  it("crossfades into the landing and in and out of the V2 one; the landing's own hand-off and the root gate's redirect are instant", () => {
    expect(routeMove("/today", "/welcome")).toBe("side");
    expect(routeMove("/welcome", "/onboarding")).toBe("none"); // the Desk → Gate hands over through EntryCurtain
    expect(routeMove("/welcome", "/today")).toBe("none");
    expect(routeMove("/welcome/v2", "/onboarding")).toBe("side");
    expect(routeMove("/today", "/welcome/v2")).toBe("side");
    expect(routeMove("/", "/welcome")).toBe("none");
    expect(routeMove("/", "/today")).toBe("none");
  });
});
