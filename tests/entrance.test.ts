import { describe, expect, it } from "vitest";
import { shouldPlayEntrance } from "@/components/today/entrance";

describe("entrance gate", () => {
  const base = { flight: false, seen: false, motionAllowed: true };
  it("plays on the first live visit", () => expect(shouldPlayEntrance(base)).toBe(true));
  it("never plays in onboarding's hand-off", () => expect(shouldPlayEntrance({ ...base, flight: true })).toBe(false));
  it("plays only once per session", () => expect(shouldPlayEntrance({ ...base, seen: true })).toBe(false));
  it("never plays with reduced motion", () => expect(shouldPlayEntrance({ ...base, motionAllowed: false })).toBe(false));
});
