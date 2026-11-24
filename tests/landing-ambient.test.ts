import { describe, expect, it } from "vitest";
import { ambientRuns } from "@/components/landing/shared/use-ambient";

describe("when an ambient loop may run", () => {
  const on = { visible: true, inView: true, hovered: false, allowed: true };

  it("runs only when the tab is visible, the area is on screen, nothing is hovered or focused, and motion is allowed", () => {
    expect(ambientRuns(on)).toBe(true);
    expect(ambientRuns({ ...on, visible: false })).toBe(false);
    expect(ambientRuns({ ...on, inView: false })).toBe(false);
    expect(ambientRuns({ ...on, hovered: true })).toBe(false);
    expect(ambientRuns({ ...on, allowed: false })).toBe(false);
  });
});
