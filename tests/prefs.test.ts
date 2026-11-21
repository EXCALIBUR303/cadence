import { describe, expect, it } from "vitest";
import { migratePrefs, resolveTheme } from "@/lib/prefs";
import { skyCore } from "@/lib/theme/sky-core";
import { SKY_VARS } from "@/lib/theme/sky-vars";
import { toggleCopy } from "@/lib/theme/toggle-copy";

const HYD = { lat: 17, lon: 78 };
const noon = Date.UTC(2026, 2, 20, 6, 30); // ≈ 12:00 in Hyderabad
const night = Date.UTC(2026, 2, 20, 16, 30); // ≈ 22:00

describe("prefs migration", () => {
  it("keeps a saved Light or Dark exactly as it was", () => {
    expect(migratePrefs({ theme: "light" }, false).mode).toBe("light");
    expect(migratePrefs({ theme: "dark", reducedMotion: true, accent: "teal" }, false)).toMatchObject({ mode: "dark", reducedMotion: true, accent: "teal" });
  });
  it("a first visit follows the sun", () => {
    expect(migratePrefs({}, false)).toMatchObject({ mode: "auto", hold: null, location: null });
  });
  it("rounds a stored location to 1° and drops junk", () => {
    expect(migratePrefs({ mode: "auto", location: { lat: 17.385, lon: 78.4867 } }, false).location).toEqual({ lat: 17, lon: 78 });
    expect(migratePrefs({ mode: "auto", location: { lat: NaN, lon: 1 } }, false).location).toBeNull();
  });
  it("a hold only survives in Auto", () => {
    expect(migratePrefs({ mode: "dark", hold: { theme: "light", until: 1 } }, false).hold).toBeNull();
  });
});

describe("resolveTheme", () => {
  const base = { hold: null, location: HYD, reducedMotion: false, accent: "iris" as const };
  it("Auto is light at noon and dark at 22:00, with sun variables", () => {
    expect(resolveTheme({ ...base, mode: "auto" }, noon)).toMatchObject({ theme: "light", sunVars: true });
    expect(resolveTheme({ ...base, mode: "auto" }, night)).toMatchObject({ theme: "dark", sunVars: true });
  });
  it("a manual mode ignores the sun", () => {
    expect(resolveTheme({ ...base, mode: "dark" }, noon)).toMatchObject({ theme: "dark", sky: null, sunVars: false });
  });
  it("a hold wins until it runs out, then the sun takes over", () => {
    const sunset = skyCore(noon, HYD.lat, HYD.lon).next;
    const p = { ...base, mode: "auto" as const, hold: { theme: "dark" as const, until: sunset } };
    expect(resolveTheme(p, noon)).toMatchObject({ theme: "dark", sunVars: false });
    expect(resolveTheme(p, sunset + 60_000)).toMatchObject({ theme: "dark", hold: null, sunVars: true });
    expect(resolveTheme({ ...p, hold: { theme: "dark", until: noon + 60_000 } }, noon + 120_000)).toMatchObject({ theme: "light", hold: null });
  });
});

describe("theme toggle words", () => {
  it("say how long a switch in Auto lasts", () => {
    expect(toggleCopy("auto", "light", null)).toMatchObject({ label: "Switch to dark theme until sunset", tip: "Dark until sunset" });
    expect(toggleCopy("auto", "dark", null)).toMatchObject({ label: "Switch to light theme until sunrise", tip: "Light until sunrise" });
    expect(toggleCopy("auto", "dark", { theme: "dark", until: 1 }).tip).toBe("Back to the sun (Light)");
    expect(toggleCopy("light", "light", null).label).toBe("Switch to dark theme");
  });
});

it("the sun changes exactly the variables prefs knows how to clear", () => {
  expect(Object.keys(skyCore(noon, 17, 78).vars).sort()).toEqual([...SKY_VARS].sort());
});
