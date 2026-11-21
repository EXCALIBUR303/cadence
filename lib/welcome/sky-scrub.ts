/**
 * "Your sky" on the landing page: scrolling scrubs the page's palette through the visitor's day,
 * from before dawn to night. The palette for each moment comes from the same `skyCore` the app's
 * Auto theme uses, sampled every 5 minutes up front, so a scroll frame only picks a sample.
 */
import { skyCore, type Sky } from "@/lib/theme/sky-core";

const MIN = 60_000;
export const SCRUB_STEP_MS = 5 * MIN;

export type SkyStop = { t: number; dark: boolean; phase: string; vars: Sky["vars"] };
export type SkyScrub = { from: number; to: number; stops: SkyStop[] };

/** From 30 minutes before civil dawn to 3 hours after civil dusk, on `now`'s day. */
export function skyScrub(now: number, lat: number | null = null, lon: number | null = null): SkyScrub {
  const { times } = skyCore(now, lat, lon);
  const from = Math.floor((times.dawn - 30 * MIN) / SCRUB_STEP_MS) * SCRUB_STEP_MS;
  const to = Math.ceil((times.dusk + 180 * MIN) / SCRUB_STEP_MS) * SCRUB_STEP_MS;
  const stops: SkyStop[] = [];
  for (let t = from; t <= to; t += SCRUB_STEP_MS) {
    const s = skyCore(t, lat, lon);
    stops.push({ t, dark: s.dark, phase: s.phase, vars: s.vars });
  }
  return { from, to, stops };
}

/** The stop for scroll progress `p` (0–1). */
export function stopAt(scrub: SkyScrub, p: number): SkyStop {
  const i = Math.round(Math.min(1, Math.max(0, p)) * (scrub.stops.length - 1));
  return scrub.stops[i];
}

export const PHASE_LABEL: Record<string, string> = {
  predawn: "Before dawn",
  dawn: "Dawn",
  day: "Day",
  golden: "Golden hour",
  dusk: "Dusk",
  night: "Night",
};
