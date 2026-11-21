import { describe, expect, it } from "vitest";
import { contrastRatio, luminance, oklchToLinear } from "@/lib/theme/oklch";

describe("oklch maths", () => {
  it("white and black are the extremes", () => {
    expect(luminance("oklch(1 0 0)")).toBeCloseTo(1, 2);
    expect(luminance("oklch(0 0 0)")).toBeCloseTo(0, 3);
    expect(contrastRatio("oklch(1 0 0)", "oklch(0 0 0)")).toBeCloseTo(21, 0);
  });
  it("agrees with hex", () => {
    expect(contrastRatio("#ffffff", "#000000")).toBeCloseTo(21, 5);
  });
  it("flags out-of-gamut colours", () => {
    expect(oklchToLinear("oklch(0.7 0.4 150)")?.[3]).toBe(false);
    expect(oklchToLinear("oklch(0.5 0.05 150)")?.[3]).toBe(true);
    expect(oklchToLinear("#fff")).toBeNull();
  });
});
