import type { BufferAttribute, DirectionalLight, FogExp2, PerspectiveCamera, Points, Scene } from "three";
import { GATE } from "@/lib/landing/gate";
import type { GateState } from "./gate-scene";

/**
 * What the scene does every frame, as a plain function (the timeline owns `state`; this only
 * reads it): the light and the haze follow it, the camera sits where the dolly and the idle drift
 * put it, the pointer adds a degree or so of look, and the motes drift. Mutating three.js objects
 * is the point of a render loop, so it lives outside the React component.
 */
export function applyFrame(o: {
  state: GateState;
  dt: number;
  dusk: boolean;
  camera: PerspectiveCamera;
  scene: Scene;
  sun: DirectionalLight | null;
  motes: Points | null;
  look: { x: number; y: number };
  now: number;
}) {
  const { state, dt, dusk, camera, scene, sun, motes, look } = o;
  if (sun) sun.intensity = state.light * (dusk ? GATE.light.dusk / GATE.light.noon : 1);
  if (scene.fog) (scene.fog as FogExp2).density = state.fog;
  camera.position.set(0, GATE.camera.height, state.z - state.drift);
  if (Math.abs(camera.fov - state.fov) > 0.001) {
    camera.fov = state.fov;
    camera.updateProjectionMatrix();
  }
  const k = Math.min(1, dt * 4);
  look.x += (state.lookX - look.x) * k;
  look.y += (state.lookY - look.y) * k;
  const rad = Math.PI / 180;
  camera.rotation.set(-look.y * GATE.lookDeg * rad, -look.x * GATE.lookDeg * rad, 0);

  if (motes) {
    const a = motes.geometry.getAttribute("position") as BufferAttribute;
    for (let i = 0; i < GATE.motes; i++) {
      a.setY(i, a.getY(i) + Math.sin(o.now / 1800 + i) * dt * 0.05);
      a.setX(i, a.getX(i) + dt * 0.04 * (1 + (i % 3)));
      if (a.getX(i) > 4) a.setX(i, -4);
    }
    a.needsUpdate = true;
  }
}

/** Place the sun's target at the middle of the path so its shadows fall on the arches. */
export function aimSun(sun: DirectionalLight) {
  sun.target.position.set(0, 1, -9);
  sun.target.updateMatrixWorld();
}

/** Scene-wide setup in the page's own colour. */
export function setupScene(scene: Scene, bg: import("three").Color, FogCtor: new (c: import("three").Color, d: number) => FogExp2) {
  scene.background = bg;
  scene.fog = new FogCtor(bg, GATE.fog.start);
}
