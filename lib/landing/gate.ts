/**
 * The Campus Gate's rules (docs/v3/ARCHITECTURE.md §5.1), kept apart from the scene so they are
 * unit-tested: when the 3D scene may run at all (the engraving poster is the answer to
 * everything else), how a slow device is recognised, and the numbers the timeline and the scene
 * share.
 */
export type GateEnv = {
  /** reduced motion: the OS, Cadence's own switch, or a preview of it */
  reduced: boolean;
  /** could a WebGL context be made? */
  webgl: boolean;
  /** `navigator.deviceMemory` in GB, when the browser reports it */
  deviceMemory?: number;
  /** `?gate=poster` and `?gate=3d`: for the gallery and for tests */
  force?: "poster" | "3d" | null;
};

export type GateVerdict = { run3d: boolean; reason?: "reduced" | "no-webgl" | "low-memory" | "forced-poster" };

/** Whether to load the 3D scene. The poster engraving is always painted first and is the fallback for every "no". */
export function gateCapability(env: GateEnv): GateVerdict {
  if (env.force === "poster") return { run3d: false, reason: "forced-poster" };
  if (env.reduced) return { run3d: false, reason: "reduced" };
  if (!env.webgl) return { run3d: false, reason: "no-webgl" };
  if (env.force === "3d") return { run3d: true };
  if (env.deviceMemory !== undefined && env.deviceMemory <= 2) return { run3d: false, reason: "low-memory" };
  return { run3d: true };
}

/**
 * A slow device: 30 frames average more than 24 ms (under about 42 fps). The first few frames are
 * left out because they compile the shaders and upload the geometry, which is slow on every
 * device (the spec says "the first 30 frames"; this is those 30 once the scene has warmed up).
 */
export function isSlowDevice(frameMs: number[], count = 30, thresholdMs = 24, warmup = 5): boolean {
  if (frameMs.length < warmup + count) return false;
  const run = frameMs.slice(warmup, warmup + count);
  return run.reduce((a, b) => a + b, 0) / count > thresholdMs;
}

/** What the timeline animates and the scene reads (the scene never owns these; GSAP does). */
export const GATE = {
  /** the arches along the path (z, towards the horizon is more negative) */
  archZ: [-4, -9, -14] as const,
  camera: { startZ: 8.5, throughZ: -12, fov: 42, throughFov: 54, height: 1.8 },
  light: { rest: 0, noon: 1.6, duskRest: 0, dusk: 1.5 },
  fog: { start: 0.06, end: 0.035 },
  /** the idle camera drift, in world units, and its half-period in seconds (yoyo, sine) */
  drift: { amount: 0.3, phoneAmount: 0.15, seconds: 14 },
  /** the pointer adds at most this many degrees of look (desktop only) */
  lookDeg: 1.5,
  motes: 40,
  dprCap: { desktop: 2, phone: 1.5 },
  /** the 3D scene's draw-call ceiling */
  maxDrawCalls: 30,
} as const;

export const dprCap = (phone: boolean) => (phone ? GATE.dprCap.phone : GATE.dprCap.desktop);
export const driftAmount = (phone: boolean) => (phone ? GATE.drift.phoneAmount : GATE.drift.amount);
