import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { skyCore } from "@/lib/theme/sky-core";
import { contrastPairs, themeTokens, withBackdrop } from "@/lib/theme/contrast-pairs";
import { contrastRatio } from "@/lib/theme/oklch";
import ref from "./fixtures/sun-reference.json";

const MIN = 60_000;

describe("skyCore is self-contained (it is inlined into the pre-paint script)", () => {
  it("gives identical results when rebuilt from its own source", () => {
    const rebuilt = new Function(`return (${skyCore.toString()})`)() as typeof skyCore;
    const now = Date.UTC(2026, 10, 21, 12, 0);
    expect(rebuilt(now, 17.4, 78.5)).toEqual(skyCore(now, 17.4, 78.5));
    expect(rebuilt(now, null, null)).toEqual(skyCore(now, null, null));
  });
  it("stays small enough to inline (unminified source; the production build minifies it to roughly half)", () => {
    expect(skyCore.toString().replace(/\s+/g, " ").length).toBeLessThan(6500);
  });
});

describe("sun times match an independent reference within ±2 minutes", () => {
  for (const r of ref as unknown as Array<Record<string, string | number>>) {
    if ("polar" in r) continue;
    it(`${r.city} ${r.date}`, () => {
      // local noon of that date (solar), so the function picks that day
      const noon = Date.parse(`${r.date}T12:00:00Z`) - ((r.lon as number) / 15) * 3600_000;
      const { times } = skyCore(noon, r.lat as number, r.lon as number);
      for (const k of ["sunrise", "sunset", "dawn", "dusk"] as const) {
        const got = { sunrise: times.rise, sunset: times.set, dawn: times.dawn, dusk: times.dusk }[k];
        // the reference picks events by UTC date, so e.g. Hyderabad's June dawn can be the next morning's
        const diff = Math.abs(got - Date.parse(r[k] as string)) % (1440 * MIN);
        expect(Math.min(diff, 1440 * MIN - diff) / MIN, `${k}`).toBeLessThan(2);
      }
    });
  }

  it("polar day and night fall back to a 06:30–18:30 solar day", () => {
    for (const d of ["2026-06-21", "2026-12-21"]) {
      const noon = Date.parse(`${d}T12:00:00Z`) - (18.96 / 15) * 3600_000;
      const { times } = skyCore(noon, 69.65, 18.96);
      expect(times.polar).toBe(true);
      expect(Math.round((times.set - times.rise) / 3600_000)).toBe(12);
    }
  });
});

describe("phases", () => {
  // Hyderabad, equinox: sunrise ≈ 00:44 UTC, sunset ≈ 12:53 UTC
  const lat = 17.39;
  const lon = 78.49;
  const at = (h: number, m = 0) => Date.UTC(2026, 2, 20, h, m);
  const { times } = skyCore(at(6), lat, lon);

  it("flips to light exactly at sunrise and to dark exactly at sunset", () => {
    expect(skyCore(times.rise - MIN, lat, lon).dark).toBe(true);
    expect(skyCore(times.rise + MIN, lat, lon).dark).toBe(false);
    expect(skyCore(times.set - MIN, lat, lon).dark).toBe(false);
    expect(skyCore(times.set + MIN, lat, lon).dark).toBe(true);
  });

  it("names the phase and the next flip", () => {
    expect(skyCore(times.rise + 10 * MIN, lat, lon).phase).toBe("dawn");
    expect(skyCore(at(6), lat, lon)).toMatchObject({ phase: "day", next: times.set });
    expect(skyCore(times.set - 20 * MIN, lat, lon).phase).toBe("golden");
    expect(skyCore(times.set + 20 * MIN, lat, lon).phase).toBe("dusk");
    expect(skyCore(times.set + 4 * 60 * MIN, lat, lon).phase).toBe("night");
    expect(skyCore(times.rise - 5 * MIN, lat, lon).phase).toBe("predawn");
    const evening = skyCore(times.set + 60 * MIN, lat, lon);
    expect(evening.next - times.rise).toBeGreaterThan(23 * 60 * MIN); // tomorrow's sunrise
  });

  it("without a location, estimates from the time zone and says so", () => {
    expect(skyCore(at(6), null, null).approx).toBe(true);
    expect(skyCore(at(6), lat, lon).approx).toBe(false);
  });
});

describe("every text and UI pair stays readable at every minute of the year (sampled every 10 min)", () => {
  const tokens = themeTokens(readFileSync("app/globals.css", "utf8"));
  const pairs = contrastPairs();
  const dates = [Date.UTC(2026, 2, 20), Date.UTC(2026, 5, 21), Date.UTC(2026, 8, 23), Date.UTC(2026, 11, 21)];
  const places: Array<[number, number]> = [[0, 0], [17, 78], [51, 0], [69, 19]];

  it("passes", () => {
    const failures = new Map<string, number>();
    let samples = 0;
    for (const d of dates) {
      for (const [lat, lon] of places) {
        for (let m = 0; m < 24 * 60; m += 10) {
          const sky = skyCore(d + m * MIN, lat, lon);
          const base = sky.dark ? tokens.dark : tokens.light;
          const t: Record<string, string> = { ...base };
          for (const [k, v] of Object.entries(sky.vars)) t[k.slice(2)] = v;
          const all = withBackdrop(t);
          for (const [fg, bg, min] of pairs) {
            const r = contrastRatio(all[fg], all[bg]);
            if (r < min) {
              const key = `${sky.phase}: ${fg} on ${bg} (need ${min})`;
              failures.set(key, Math.min(failures.get(key) ?? 99, r));
            }
          }
          samples++;
        }
      }
    }
    expect(samples).toBe(4 * 4 * 144);
    expect([...failures].map(([k, r]) => `${k} → ${r.toFixed(2)}`)).toEqual([]);
  });
});
