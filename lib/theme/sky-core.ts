/**
 * The sky, in one self-contained function.
 *
 * `skyCore` is inlined into the pre-paint script in `app/layout.tsx` via
 * `skyCore.toString()`, so it MUST NOT reference anything outside its own body (no imports,
 * no module constants, no helpers declared elsewhere). `tests/sky.test.ts` runs it through
 * `new Function` to prove that. The app imports it normally (`lib/sun/solar.ts`, `lib/theme/sky.ts`).
 *
 * Sun times: NOAA solar coordinates (declination + equation of time), refined at each event
 * time, so within a minute or so below the polar circles; checked against an independent implementation
 * (`tests/fixtures/sun-reference.json`, generated with the `astral` Python library).
 *
 * Phases (PLAN_V2 §3.1):
 *   light family: dawn (sunrise → +45 min) · day · golden (sunset −60 min → sunset)
 *   dark family:  dusk (sunset → civil dusk +30 min) · night · before dawn (civil dawn → sunrise)
 * Light and dark flip only at sunrise and sunset; inside a family the surface colours glide
 * between keyframes in OKLCH. Only surfaces, hairlines and terracotta change; text and
 * subject pigments are fixed per family (their contrast is proven in `tests/sky.test.ts`).
 *
 * @param now  epoch ms
 * @param lat  degrees north, or null for "unknown" (20° N is assumed)
 * @param lon  degrees east, or null (estimated from the time-zone offset: offset/60 × 15°)
 */
export function skyCore(now: number, lat: number | null, lon: number | null) {
  const approx = lat == null || lon == null;
  const la = approx ? 20 : (lat as number);
  const lo = approx ? -new Date(now).getTimezoneOffset() / 4 : (lon as number);
  const RAD = Math.PI / 180;
  const DAY = 86400000;
  const MIN = 60000;

  // NOAA solar coordinates at Julian day jd: declination (radians) and equation of time (minutes)
  function sun(jd: number) {
    const c = (jd - 2451545) / 36525;
    const L0 = ((280.46646 + c * (36000.76983 + c * 0.0003032)) % 360) * RAD;
    const M = (357.52911 + c * (35999.05029 - 0.0001537 * c)) * RAD;
    const e = 0.016708634 - c * (0.000042037 + 0.0000001267 * c);
    const C = Math.sin(M) * (1.914602 - c * (0.004817 + 0.000014 * c)) + Math.sin(2 * M) * (0.019993 - 0.000101 * c) + Math.sin(3 * M) * 0.000289;
    const om = (125.04 - 1934.136 * c) * RAD;
    const lam = (L0 / RAD + C - 0.00569 - 0.00478 * Math.sin(om)) * RAD;
    const eps = (23 + (26 + (21.448 - c * (46.815 + c * (0.00059 - c * 0.001813))) / 60) / 60 + 0.00256 * Math.cos(om)) * RAD;
    const y = Math.tan(eps / 2) * Math.tan(eps / 2);
    const eot = (4 / RAD) * (y * Math.sin(2 * L0) - 2 * e * Math.sin(M) + 4 * e * y * Math.sin(M) * Math.cos(2 * L0) - 0.5 * y * y * Math.sin(4 * L0) - 1.25 * e * e * Math.sin(2 * M));
    return { dec: Math.asin(Math.sin(eps) * Math.sin(lam)), eot: eot };
  }

  // Sun events for local solar day index n (days since 2000-01-01, local solar time).
  function events(n: number) {
    const day0 = 2451544.5 + n; // that date, 00:00 UTC, as a Julian day
    const toMs = function (jd: number) {
      return (jd - 2440587.5) * DAY;
    };
    const noonAt = function (jd: number) {
      return day0 + (720 - 4 * lo - sun(jd).eot) / 1440;
    };
    const noon = noonAt(noonAt(day0 + 0.5));
    // time of the sun at altitude alt (degrees), before (-1) or after (+1) noon; null if it never gets there
    const at = function (alt: number, side: number) {
      let t = noon;
      for (let k = 0; k < 3; k++) {
        const d = sun(t).dec;
        const c = (Math.sin(alt * RAD) - Math.sin(la * RAD) * Math.sin(d)) / (Math.cos(la * RAD) * Math.cos(d));
        if (c < -1 || c > 1) return null;
        t = noonAt(t) + (side * Math.acos(c)) / RAD / 360;
      }
      return toMs(t);
    };
    const rise = at(-0.833, -1);
    const set = at(-0.833, 1);
    const nm = toMs(noon);
    if (rise == null || set == null) {
      // polar day or night: a plain 06:30–18:30 (local solar time) day
      return { rise: nm - 5.5 * 3600000, set: nm + 6.5 * 3600000, dawn: nm - 6 * 3600000, dusk: nm + 7 * 3600000, polar: true };
    }
    const dawn = at(-6, -1);
    const dusk = at(-6, 1);
    return { rise: rise, set: set, dawn: dawn == null ? rise - 30 * MIN : dawn, dusk: dusk == null ? set + 30 * MIN : dusk, polar: false };
  }

  const n = Math.floor((now / DAY + 2440587.5 + lo / 360) - 2451544.5);
  const t = events(n);

  // [L, C, H, alpha] keyframes for: bg, surface-1, surface-2, surface-3, border, border-strong, accent-terracotta
  const P: Record<string, number[][]> = {
    dawn: [[0.968, 0.018, 32], [0.988, 0.009, 42], [0.948, 0.021, 32], [0.924, 0.024, 30], [0.45, 0.03, 35, 0.14], [0.45, 0.03, 35, 0.24], [0.56, 0.15, 34]],
    day: [[0.975, 0.012, 80], [0.99, 0.006, 85], [0.955, 0.014, 80], [0.93, 0.016, 78], [0.45, 0.03, 60, 0.14], [0.45, 0.03, 60, 0.24], [0.56, 0.15, 40]],
    golden: [[0.966, 0.026, 76], [0.987, 0.013, 82], [0.945, 0.03, 74], [0.92, 0.033, 72], [0.45, 0.04, 62, 0.15], [0.45, 0.04, 62, 0.25], [0.55, 0.155, 46]],
    dusk: [[0.18, 0.02, 45], [0.215, 0.022, 45], [0.25, 0.024, 46], [0.285, 0.025, 46], [0.95, 0.03, 60, 0.09], [0.95, 0.03, 60, 0.17], [0.75, 0.135, 42]],
    night: [[0.17, 0.012, 60], [0.205, 0.012, 60], [0.24, 0.013, 60], [0.275, 0.014, 60], [0.95, 0.02, 80, 0.09], [0.95, 0.02, 80, 0.17], [0.74, 0.13, 45]],
    predawn: [[0.165, 0.014, 255], [0.2, 0.015, 255], [0.235, 0.016, 252], [0.27, 0.017, 250], [0.95, 0.015, 240, 0.09], [0.95, 0.015, 240, 0.17], [0.73, 0.12, 45]],
  };
  const NAMES = ["--bg", "--surface-1", "--surface-2", "--surface-3", "--border", "--border-strong", "--accent-terracotta"];

  // f in [0,1]: 0 = a, 1 = b, eased
  function mix(a: string, b: string, f: number) {
    const e = f <= 0 ? 0 : f >= 1 ? 1 : f * f * (3 - 2 * f);
    const out: Record<string, string> = {};
    for (let i = 0; i < NAMES.length; i++) {
      const x = P[a][i];
      const y = P[b][i];
      const dh = ((y[2] - x[2] + 540) % 360) - 180; // shortest way round the hue circle
      const v = [x[0] + (y[0] - x[0]) * e, x[1] + (y[1] - x[1]) * e, (x[2] + dh * e + 360) % 360];
      let s = "oklch(" + v[0].toFixed(4) + " " + v[1].toFixed(4) + " " + v[2].toFixed(2);
      if (x.length > 3) s += " / " + (x[3] + (y[3] - x[3]) * e).toFixed(3);
      out[NAMES[i]] = s + ")";
    }
    return out;
  }

  let dark: boolean;
  let phase: string;
  let vars: Record<string, string>;
  let next: number;
  if (now < t.rise) {
    dark = true;
    next = t.rise;
    if (now >= t.dawn) {
      phase = "predawn";
      vars = mix("night", "predawn", (now - t.dawn) / Math.max(MIN, t.rise - t.dawn));
    } else {
      phase = "night";
      vars = mix("night", "night", 0);
    }
  } else if (now < t.set) {
    dark = false;
    next = t.set;
    if (now < t.rise + 45 * MIN) {
      phase = "dawn";
      vars = mix("dawn", "day", (now - t.rise) / (45 * MIN));
    } else if (now >= t.set - 60 * MIN) {
      phase = "golden";
      vars = mix("day", "golden", (now - (t.set - 60 * MIN)) / (60 * MIN));
    } else {
      phase = "day";
      vars = mix("day", "day", 0);
    }
  } else {
    dark = true;
    next = events(n + 1).rise;
    const end = t.dusk + 30 * MIN;
    if (now < end) {
      phase = "dusk";
      vars = mix("dusk", "night", (now - t.set) / Math.max(MIN, end - t.set));
    } else {
      phase = "night";
      vars = mix("night", "night", 0);
    }
  }
  return { dark: dark, phase: phase, vars: vars, next: next, times: t, approx: approx };
}

export type Sky = ReturnType<typeof skyCore>;
