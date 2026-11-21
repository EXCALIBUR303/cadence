import { skyCore } from "@/lib/theme/sky-core";

export type SolarTimes = { rise: number; set: number; dawn: number; dusk: number; polar: boolean; approx: boolean };

/**
 * Sunrise, sunset and civil dawn/dusk (epoch ms) for the local day that contains `date`.
 * `lat`/`lon` null = estimate from the time zone (20° N); `approx` says so.
 * The maths lives in `lib/theme/sky-core.ts` so the pre-paint script and the app agree.
 */
export function solarTimes(date: Date | number, lat: number | null, lon: number | null): SolarTimes {
  const s = skyCore(+date, lat, lon);
  return { ...s.times, approx: s.approx };
}
