import { describe, expect, it } from "vitest";
import { GATE, dprCap, driftAmount, gateCapability, isSlowDevice } from "@/lib/landing/gate";

const ok = { reduced: false, webgl: true } as const;

describe("when the 3D Gate may run", () => {
  it("runs on a capable device", () => {
    expect(gateCapability(ok)).toEqual({ run3d: true });
    expect(gateCapability({ ...ok, deviceMemory: 8 })).toEqual({ run3d: true });
  });

  it("falls back to the poster for reduced motion, no WebGL and low memory", () => {
    expect(gateCapability({ ...ok, reduced: true })).toEqual({ run3d: false, reason: "reduced" });
    expect(gateCapability({ ...ok, webgl: false })).toEqual({ run3d: false, reason: "no-webgl" });
    expect(gateCapability({ ...ok, deviceMemory: 2 })).toEqual({ run3d: false, reason: "low-memory" });
    expect(gateCapability({ ...ok, deviceMemory: 0.5 })).toEqual({ run3d: false, reason: "low-memory" });
  });

  it("reduced motion always wins, even over a forced 3D preview", () => {
    expect(gateCapability({ ...ok, reduced: true, force: "3d" }).run3d).toBe(false);
  });

  it("?gate=poster forces the poster, and ?gate=3d skips only the memory check, never WebGL", () => {
    expect(gateCapability({ ...ok, force: "poster" })).toEqual({ run3d: false, reason: "forced-poster" });
    expect(gateCapability({ ...ok, deviceMemory: 1, force: "3d" }).run3d).toBe(true);
    expect(gateCapability({ ...ok, webgl: false, force: "3d" }).run3d).toBe(false);
  });
});

describe("recognising a slow device", () => {
  it("is slow when 30 frames average over 24 ms", () => {
    expect(isSlowDevice(Array(35).fill(30))).toBe(true);
    expect(isSlowDevice(Array(35).fill(16.7))).toBe(false);
  });

  it("ignores the warm-up frames (shader compile), so one early hitch is not slow", () => {
    expect(isSlowDevice([400, 250, 120, 40, 20, ...Array(30).fill(16)])).toBe(false);
    expect(isSlowDevice([...Array(5).fill(16), ...Array(30).fill(30)])).toBe(true);
  });

  it("waits until it has enough frames, and judges only the first 30 after the warm-up", () => {
    expect(isSlowDevice(Array(10).fill(100))).toBe(false);
    expect(isSlowDevice([...Array(35).fill(16), ...Array(30).fill(100)])).toBe(false);
  });
});

describe("shared numbers", () => {
  it("three arches recede along the path, and the camera dollies through the middle one", () => {
    expect(GATE.archZ).toHaveLength(3);
    const [a, b, c] = GATE.archZ;
    expect(a).toBeGreaterThan(b);
    expect(b).toBeGreaterThan(c);
    expect(GATE.camera.startZ).toBeGreaterThan(a);
    expect(GATE.camera.throughZ).toBeLessThan(b);
    expect(GATE.camera.throughZ).toBeGreaterThan(c);
    expect(GATE.camera.throughFov).toBeGreaterThan(GATE.camera.fov);
  });

  it("a phone caps its pixel ratio at 1.5 and halves the drift", () => {
    expect(dprCap(true)).toBe(1.5);
    expect(dprCap(false)).toBe(2);
    expect(driftAmount(true)).toBe(driftAmount(false) / 2);
  });

  it("the haze thins as the light rises, and 40 motes, under 30 draw calls", () => {
    expect(GATE.fog.end).toBeLessThan(GATE.fog.start);
    expect(GATE.motes).toBe(40);
    expect(GATE.maxDrawCalls).toBe(30);
  });
});
