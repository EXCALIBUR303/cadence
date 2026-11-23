import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { contrastPairs, themeTokens, withBackdrop, withDerived } from "@/lib/theme/contrast-pairs";
import { contrastRatio } from "@/lib/theme/oklch";
import { interaction, stage, gsapEase, chart } from "@/lib/motion";

const css = readFileSync(new URL("../app/globals.css", import.meta.url), "utf8");
const { dark, light } = themeTokens(css);
const L = (c: string) => +c.match(/^oklch\(([\d.]+)/)![1];

/** The V3 tokens (docs/v3/ARCHITECTURE.md §1) exist in both theme blocks, are bridged to Tailwind, and are derived exactly as the tests assume. */
describe("V3 design tokens", () => {
  it("declares every new token in the dark base and the light block", () => {
    for (const name of ["surface-0", "surface-4", "stone", "stone-faint", "sunlight", "remaining", "hatch", "shadow-l0", "shadow-l1"]) {
      expect(dark[name], `dark --${name}`).toBeTruthy();
      expect(light[name], `light --${name}`).toBeTruthy();
    }
    expect(dark["dur-hover"]).toBe("160ms");
  });

  it("bridges them to Tailwind utilities", () => {
    for (const name of ["surface-0", "surface-4", "stone", "stone-faint", "sunlight"]) expect(css).toContain(`--color-${name}: var(--${name});`);
    for (const n of [0, 1]) expect(css).toContain(`--shadow-elev-${n}: var(--shadow-l${n});`);
  });

  it("CSS and the contrast checker derive the sunken well, top sheet and stone with the same offsets", () => {
    // the CSS side
    expect(css).toMatch(/--surface-0: oklch\(from var\(--bg\) calc\(l - 0\.025\) c h\)/);
    expect(light["surface-4"]).toBe("oklch(from var(--surface-1) calc(l + 0.005) c h)");
    expect(dark["surface-4"]).toBe("var(--surface-3)");
    expect(dark.stone).toBe("oklch(from var(--text) calc(l - 0.24) c h)");
    expect(light.stone).toBe("oklch(from var(--text) calc(l + 0.28) c h)");
    // the TypeScript side
    const d = withDerived(dark);
    const l = withDerived(light);
    expect(L(d["surface-0"])).toBeCloseTo(L(dark.bg) - 0.025, 3);
    expect(L(l["surface-0"])).toBeCloseTo(L(light.bg) - 0.025, 3);
    expect(d["surface-4"]).toBe(dark["surface-3"]);
    expect(L(l["surface-4"])).toBeCloseTo(L(light["surface-1"]) + 0.005, 3);
    expect(L(d.stone)).toBeCloseTo(L(dark.text) - 0.24, 3);
    expect(L(l.stone)).toBeCloseTo(L(light.text) + 0.28, 3);
  });

  it("levels get lighter going up in dark and whiter in light", () => {
    const d = withDerived(dark);
    expect(L(d["surface-0"])).toBeLessThan(L(d.bg));
    expect(L(d["surface-3"])).toBeGreaterThan(L(d["surface-1"]));
    const l = withDerived(light);
    expect(L(l["surface-0"])).toBeLessThan(L(l.bg));
    expect(L(l["surface-4"])).toBeGreaterThan(L(l["surface-1"]));
  });

  it("every new pair passes, in both themes", () => {
    const pairs = contrastPairs().filter(([fg, bg]) => ["surface-0", "surface-4", "stone"].some((n) => fg === n || bg === n));
    expect(pairs.length).toBeGreaterThan(20);
    for (const [name, t] of [["dark", withBackdrop(dark)], ["light", withBackdrop(light)]] as const) {
      for (const [fg, bg, min] of pairs) expect(contrastRatio(t[fg], t[bg]), `${name} ${fg} on ${bg}`).toBeGreaterThanOrEqual(min);
    }
  });

  it("uses opacity for nothing that is disabled or remaining: hatch is a pattern", () => {
    expect(dark.hatch).toContain("repeating-linear-gradient");
    expect(light.hatch).toContain("repeating-linear-gradient");
  });
});

describe("V3 motion tokens", () => {
  it("press is 0.98, hover 160 ms and the hover lift 2 px", () => {
    expect(interaction.pressScale).toBe(0.98);
    expect(interaction.hoverMs).toBe(160);
    expect(interaction.hoverLiftPx).toBe(-2);
  });
  it("landing stages, GSAP ease names and chart timings are as specified", () => {
    expect(stage).toEqual({ beat: 0.12, phrase: 0.6, scene: 1.2, act: 2.4 });
    expect(gsapEase).toEqual({ out: "cadence.out", inOut: "cadence.inout", in: "power2.in" });
    expect(chart).toMatchObject({ enterMs: 700, staggerMs: 30, updateMs: 450 });
  });
});
