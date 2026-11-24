"use client";

import { Canvas } from "@react-three/fiber";
import type { RefObject } from "react";
import { ACESFilmicToneMapping, SRGBColorSpace } from "three";
import { dprCap } from "@/lib/landing/gate";
import { GateScene, type GateState, type GateStats } from "./gate-scene";

/**
 * The 3D chunk's entry (loaded with `next/dynamic`, after first paint). One Canvas, capped pixel
 * ratio, no antialiasing on a phone. It tells its parent when the first frame is on screen
 * (`onReady`), whether the device is too slow (`onSlow`), and its draw calls (`onStats`).
 */
export default function GateCanvas({
  stateRef,
  phone,
  running,
  onReady,
  onSlow,
  onStats,
}: {
  stateRef: RefObject<GateState>;
  phone: boolean;
  running: boolean;
  onReady: () => void;
  onSlow: () => void;
  onStats: (s: GateStats) => void;
}) {
  return (
    <Canvas
      shadows="percentage"
      dpr={[1, dprCap(phone)]}
      frameloop={running ? "always" : "never"}
      gl={{ antialias: !phone, powerPreference: "high-performance", alpha: false }}
      camera={{ fov: 42, near: 0.1, far: 120, position: [0, 1.8, 8.5] }}
      onCreated={({ gl, invalidate }) => {
        gl.toneMapping = ACESFilmicToneMapping;
        gl.outputColorSpace = SRGBColorSpace;
        invalidate();
        requestAnimationFrame(() => requestAnimationFrame(onReady));
      }}
      style={{ position: "absolute", inset: 0 }}
    >
      <GateScene stateRef={stateRef} phone={phone} onSlow={onSlow} onStats={onStats} />
    </Canvas>
  );
}
