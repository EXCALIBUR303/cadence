import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { EXIT_RATIO, PANEL_MS, SURFACE_MAX_MS, entranceDelay, exitAfter, springs, tweens } from "@/lib/motion";
import { ROUTE_SHIFT, placeOf, routeFrames, routeMove, type RouteMove } from "@/lib/route-motion";
import { themeTokens, withBackdrop } from "@/lib/theme/contrast-pairs";
import { luminance } from "@/lib/theme/oklch";

describe("which way a navigation moves", () => {
  it.each<[string, string, RouteMove]>([
    // sideways between the three tabs: a crossfade
    ["/today", "/subjects", "side"],
    ["/subjects", "/schedule", "side"],
    ["/schedule", "/today", "side"],
    // deeper and back
    ["/subjects", "/subjects/abc", "deeper"],
    ["/today", "/subjects/abc", "deeper"],
    ["/subjects/abc", "/subjects", "back"],
    ["/subjects/abc", "/today", "back"],
    // one subject to another is the same depth
    ["/subjects/abc", "/subjects/xyz", "side"],
    // Study Mode never slides
    ["/subjects/abc", "/subjects/abc/study/m1", "study-in"],
    ["/today", "/subjects/abc/study/m1", "study-in"],
    ["/subjects/abc/study/m1", "/subjects/abc", "study-out"],
    ["/subjects/abc/study/m1", "/today", "study-out"],
    ["/subjects/abc/study/m1", "/subjects/abc/study/m2", "side"],
    ["/today", "/focus", "study-in"],
    ["/focus", "/today", "study-out"],
    ["/subjects/abc/study/m1", "/focus", "side"],
    // onboarding's hand-off is an instant swap, both ways
    ["/onboarding", "/today", "none"],
    ["/today", "/onboarding", "none"],
    ["/today", "/today", "none"],
    // the four landing concepts hand over through EntryCurtain, so the route itself does not move
    ["/welcome/gate", "/today", "none"],
    ["/welcome/orbit", "/onboarding", "none"],
    ["/welcome/blueprint", "/today", "none"],
    ["/welcome/desk", "/onboarding", "none"],
    // ...and so does the landing itself, the Desk → Gate at /welcome
    ["/welcome", "/onboarding", "none"],
    ["/welcome", "/today", "none"],
    // the V2 landing (kept at /welcome/v2) still crossfades, and the gallery moves like any page
    ["/welcome/v2", "/onboarding", "side"],
    ["/welcome/v2", "/today", "side"],
    ["/dev/landings", "/welcome/gate", "side"],
  ])("%s → %s is %s", (from, to, move) => {
    expect(routeMove(from, to)).toBe(move);
  });

  it("ignores the query string", () => {
    expect(placeOf("/schedule?tab=exams")).toEqual(placeOf("/schedule"));
  });
});

describe("route animations stay inside the motion rules", () => {
  const moves: RouteMove[] = ["deeper", "back", "side", "study-in", "study-out"];

  it("every move finishes within 400 ms and animates only opacity and transform", () => {
    for (const m of moves) {
      for (const side of ["old", "new"] as const) {
        const f = routeFrames(m, side)!;
        expect(f, `${m} ${side}`).not.toBeNull();
        const end = Number(f.options.delay ?? 0) + Number(f.options.duration);
        expect(end, `${m} ${side}`).toBeLessThanOrEqual(SURFACE_MAX_MS);
        for (const k of f.keyframes) for (const prop of Object.keys(k)) expect(["opacity", "transform"], `${m} ${side}: ${prop}`).toContain(prop);
      }
    }
  });

  it("the leaving page goes at 70% of the arriving page's pace", () => {
    for (const m of ["deeper", "back", "side"] as const) {
      expect(routeFrames(m, "old")!.options.duration).toBe(Math.round(tweens.route.duration * 1000 * EXIT_RATIO));
      expect(routeFrames(m, "new")!.options.duration).toBe(tweens.route.duration * 1000);
    }
  });

  it("deeper comes in from the right, back from the left; Study never slides", () => {
    const from = (m: RouteMove) => routeFrames(m, "new")!.keyframes[0].transform;
    expect(from("deeper")).toBe(`translateX(${ROUTE_SHIFT.depth.in}px)`);
    expect(from("back")).toBe(`translateX(-${ROUTE_SHIFT.depth.in}px)`);
    expect(from("side")).toBe(`translateY(${ROUTE_SHIFT.side.in}px)`);
    for (const m of ["study-in", "study-out"] as const) {
      for (const side of ["old", "new"] as const) for (const k of routeFrames(m, side)!.keyframes) expect(k.transform).toBeUndefined();
    }
    // the PDF only fades up once the page has dimmed
    const dim = routeFrames("study-in", "old")!.options;
    expect(Number(routeFrames("study-in", "new")!.options.delay)).toBeGreaterThan(Number(dim.duration) * 0.8);
  });

  it("onboarding's hand-off has no animation at all", () => {
    expect(routeFrames("none", "old")).toBeNull();
    expect(routeFrames("none", "new")).toBeNull();
  });
});

describe("motion tokens (PLAN_V2_MOTION §3)", () => {
  it("route is 280 ms on the out-expo curve", () => {
    expect(tweens.route).toEqual({ duration: 0.28, ease: [0.16, 1, 0.3, 1] });
  });

  it("panel is spring {400, 38}, nearly critically damped", () => {
    expect(springs.panel).toMatchObject({ type: "spring", stiffness: 400, damping: 38 });
    const zeta = springs.panel.damping / (2 * Math.sqrt(springs.panel.stiffness * springs.panel.mass));
    expect(zeta).toBeGreaterThan(0.9);
    // settles to 1% in about PANEL_MS (envelope e^(-ζω t))
    const settleMs = (Math.log(100) / (zeta * Math.sqrt(springs.panel.stiffness))) * 1000;
    expect(Math.abs(settleMs - PANEL_MS)).toBeLessThan(15);
  });

  it("scan is linear: it only glides between real progress reports", () => {
    expect(tweens.scan.ease).toBe("linear");
  });

  it("exits run at 70% and ease in", () => {
    expect(exitAfter(240)).toMatchObject({ duration: 0.168 });
  });

  it("lists stagger 40 ms, capped at 8 items", () => {
    expect(entranceDelay(0)).toBe(0);
    expect(entranceDelay(3)).toBeCloseTo(0.12);
    expect(entranceDelay(8)).toBeCloseTo(0.32);
    expect(entranceDelay(30)).toBe(entranceDelay(8));
  });
});

describe("background layer", () => {
  const css = readFileSync("app/globals.css", "utf8");
  const tokens = themeTokens(css);

  it("is a 1 px dot lattice on a 24 px grid, drawn on <body> with a gradient (no DOM)", () => {
    expect(tokens.dark["dot-gap"]).toBe("24px");
    expect(css).toMatch(/body\s*\{[^}]*radial-gradient\(circle, var\(--dot\)/);
  });

  it("dots and rings follow the text colour, at a few percent", () => {
    for (const t of [tokens.dark, tokens.light]) {
      expect(t.dot).toMatch(/color-mix\(in oklab, var\(--text\) \d+%, transparent\)/);
      const b = withBackdrop(t);
      // a faint tint of the desk toward the ink: between the two, much nearer the desk
      const lb = luminance(b.bg), lt = luminance(b.text), ld = luminance(b["dot-on-bg"]);
      expect(ld).not.toBeCloseTo(lb, 4);
      expect(Math.abs(ld - lb)).toBeLessThan(Math.abs(lt - lb) * 0.15);
    }
  });

  it("Study Mode has none of it", () => {
    expect(css).toMatch(/html\[data-study\] body\s*\{\s*background: var\(--bg\);/);
  });
});
