"use client";

import { useFrame, useThree } from "@react-three/fiber";
import type { PerspectiveCamera } from "three";
import { useEffect, useMemo, useRef, type RefObject } from "react";
import {
  AdditiveBlending,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  DirectionalLight,
  ExtrudeGeometry,
  FogExp2,
  Group,
  Points,
  PointsMaterial,
  Shape,
  Vector3,
} from "three";
import { GATE, isSlowDevice } from "@/lib/landing/gate";
import { aimSun, applyFrame, setupScene } from "./frame";
import { useGatePalette } from "./palette";

/** The values GSAP owns and the scene only reads (the timeline tweens this plain object). */
export type GateState = {
  /** directional light, 0 to GATE.light.noon (the dusk scene scales it down) */
  light: number;
  /** fog density */
  fog: number;
  /** camera z and field of view: the dolly through the middle arch */
  z: number;
  fov: number;
  /** the idle drift forward, in world units */
  drift: number;
  /** pointer look, -1 to 1 */
  lookX: number;
  lookY: number;
};

export type GateStats = { calls: number; triangles: number };

/** One arch wall: a slab with a round-headed opening cut through it, made from a rectangle and a semicircle. */
function archWallGeometry(width: number, height: number, radius: number, openingHeight: number, depth: number): ExtrudeGeometry {
  const s = new Shape();
  const left = width / 2 - radius;
  const right = width / 2 + radius;
  s.moveTo(0, 0);
  s.lineTo(left, 0);
  s.lineTo(left, openingHeight);
  s.absarc(width / 2, openingHeight, radius, Math.PI, 0, true);
  s.lineTo(right, 0);
  s.lineTo(width, 0);
  s.lineTo(width, height);
  s.lineTo(0, height);
  s.closePath();
  const g = new ExtrudeGeometry(s, { depth, bevelEnabled: false, curveSegments: 20 });
  g.translate(-width / 2, 0, -depth / 2);
  return g;
}

/**
 * Merge un-indexed geometries into one (so several boxes and gables are a single draw call). Only
 * position, normal and uv are kept, which is all these meshes have.
 */
function mergeFlat(parts: BufferGeometry[]): BufferGeometry {
  const out = new BufferGeometry();
  for (const name of ["position", "normal", "uv"] as const) {
    const size = name === "uv" ? 2 : 3;
    const total = parts.reduce((n, g) => n + g.getAttribute(name).count, 0);
    const data = new Float32Array(total * size);
    let at = 0;
    for (const g of parts) {
      const a = g.getAttribute(name);
      data.set(a.array as Float32Array, at);
      at += a.count * size;
    }
    out.setAttribute(name, new BufferAttribute(data, size));
  }
  return out;
}

/** A pitched roof: a triangle extruded along its length (a gable seen end on). */
function gableGeometry(w: number, h: number, d: number): ExtrudeGeometry {
  const s = new Shape();
  s.moveTo(-w / 2, 0);
  s.lineTo(w / 2, 0);
  s.lineTo(0, h);
  s.closePath();
  const g = new ExtrudeGeometry(s, { depth: d, bevelEnabled: false });
  g.translate(0, 0, -d / 2);
  return g;
}

/** The roofline on the horizon: a dozen boxes and gables merged into one mesh. */
function rooflineGeometry(): BufferGeometry {
  const parts: BufferGeometry[] = [];
  let x = -46;
  let i = 0;
  while (x < 46) {
    const w = 3.2 + ((i * 7) % 5) * 0.9;
    const h = 2.4 + ((i * 5) % 4) * 0.9;
    // extruded shapes have no index, so every part is made un-indexed before they are merged
    const box = new BoxGeometry(w, h, 3).toNonIndexed();
    box.translate(x + w / 2, h / 2, -42);
    parts.push(box);
    if (i % 3 === 0) {
      const roof = gableGeometry(w + 0.6, 1.5 + (i % 2) * 0.8, 3.2);
      roof.translate(x + w / 2, h, -42);
      parts.push(roof);
    }
    x += w + 0.6;
    i++;
  }
  return mergeFlat(parts);
}

/**
 * The Campus Gate (docs/v3/ARCHITECTURE.md §5.1), all of it made in code: three arch walls along
 * a path with six piers (one merged mesh), a stone path and a lawn, a horizon of roofs (one merged
 * mesh), one low sun (a directional light with a 1024 shadow map), haze, and 40 dust motes as a
 * single Points object (desktop only). In the dark theme it is dusk: a cool moon, lamplight in
 * the arches. About a dozen draw calls.
 */
export function GateScene({ stateRef, phone, onSlow, onStats }: { stateRef: RefObject<GateState>; phone: boolean; onSlow: () => void; onStats: (s: GateStats) => void }) {
  const palette = useGatePalette();
  const { camera, scene, gl } = useThree();
  const sunRef = useRef<DirectionalLight>(null);
  const group = useRef<Group>(null);
  const motes = useRef<Points>(null);
  const frames = useRef<number[]>([]);
  const reported = useRef({ slow: false, stats: false });
  const look = useRef({ x: 0, y: 0 });

  const geo = useMemo(() => {
    const wall = archWallGeometry(9, 7, 1.8, 3.8, 1.1);
    // piers flank each arch: one merged geometry for all six
    const piers: BufferGeometry[] = [];
    for (const z of GATE.archZ) for (const side of [-1, 1]) {
      const b = new BoxGeometry(0.9, 4.4, 1.5).toNonIndexed();
      b.translate(side * 3.15, 2.2, z + 0.9);
      piers.push(b);
    }
    return { wall, piers: mergeFlat(piers), roofline: rooflineGeometry(), path: new BoxGeometry(5, 0.1, 70), lawn: new BoxGeometry(160, 0.05, 160) };
  }, []);

  const moteGeo = useMemo(() => {
    const g = new BufferGeometry();
    const p = new Float32Array(GATE.motes * 3);
    for (let i = 0; i < GATE.motes; i++) {
      p[i * 3] = (Math.sin(i * 12.9898) * 43758.5453 % 1) * 7;
      p[i * 3 + 1] = 0.4 + Math.abs(Math.sin(i * 78.233) * 3.2);
      p[i * 3 + 2] = -2 - Math.abs(Math.sin(i * 39.346) * 14);
    }
    g.setAttribute("position", new BufferAttribute(p, 3));
    return g;
  }, []);
  // a soft round sprite for the motes (a 32 px radial gradient), so they read as dust and not as squares
  const moteMat = useMemo(() => {
    const c = document.createElement("canvas");
    c.width = c.height = 32;
    const g = c.getContext("2d")!;
    const grad = g.createRadialGradient(16, 16, 0, 16, 16, 16);
    grad.addColorStop(0, "rgba(255,255,255,1)");
    grad.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = grad;
    g.fillRect(0, 0, 32, 32);
    return new PointsMaterial({ size: 0.16, map: new CanvasTexture(c), transparent: true, opacity: 0.7, depthWrite: false, blending: AdditiveBlending });
  }, []);

  // scene-wide setup: background and fog in the page's own colour, soft shadows, a sun that looks at the path
  useEffect(() => {
    setupScene(scene, palette.bg, FogExp2);
  }, [scene, palette.bg]);
  useEffect(() => {
    if (sunRef.current) aimSun(sunRef.current);
  }, [palette.dark]);

  useFrame((_, dt) => {
    applyFrame({ state: stateRef.current, dt, dusk: palette.dark, camera: camera as PerspectiveCamera, scene, sun: sunRef.current, motes: motes.current, look: look.current, now: performance.now() });
    // slow-device check and the draw-call report, once
    const r = reported.current;
    if (!r.slow) {
      frames.current.push(dt * 1000);
      if (frames.current.length >= 35) {
        r.slow = true;
        if (isSlowDevice(frames.current)) onSlow();
      }
    }
    if (!r.stats && frames.current.length > 8) {
      r.stats = true;
      onStats({ calls: gl.info.render.calls, triangles: gl.info.render.triangles });
    }
  });

  const sunPos = useMemo(() => new Vector3(-14, 5.5, 4), []);
  const dusk = palette.dark;
  // the dark theme's stone tokens are deep browns: at dusk the lit stone is lifted so the arches read
  const stone = dusk ? palette.stone.clone().multiplyScalar(2.6) : palette.stone;
  const paper = dusk ? palette.paper.clone().multiplyScalar(2.6) : palette.paper;
  return (
    <group ref={group}>
      {/* the low sun from the left (a cool moon at dusk) */}
      <directionalLight
        ref={sunRef}
        color={dusk ? palette.moon : palette.sun}
        position={dusk ? [12, 9, 2] : sunPos}
        intensity={0}
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-camera-left={-18}
        shadow-camera-right={18}
        shadow-camera-top={16}
        shadow-camera-bottom={-4}
        shadow-camera-near={1}
        shadow-camera-far={60}
        shadow-bias={-0.0004}
      />
      <hemisphereLight args={[dusk ? "#6d7fb8" : palette.bg, dusk ? "#3a2c22" : palette.ground, dusk ? 1.35 : 0.75]} />
      {dusk && GATE.archZ.map((z) => <pointLight key={z} position={[0, 2.6, z + 0.6]} color={palette.lamp} intensity={60} distance={16} decay={2} />)}

      {/* three arches along the path */}
      {GATE.archZ.map((z) => (
        <mesh key={z} geometry={geo.wall} position={[0, 0, z]} castShadow receiveShadow>
          <meshStandardMaterial color={stone} roughness={0.95} metalness={0} />
        </mesh>
      ))}
      <mesh geometry={geo.piers} castShadow receiveShadow>
        <meshStandardMaterial color={paper} roughness={0.9} />
      </mesh>
      {/* the path and the lawn */}
      <mesh geometry={geo.path} position={[0, 0.05, -14]} receiveShadow>
        <meshStandardMaterial color={paper} roughness={1} />
      </mesh>
      <mesh geometry={geo.lawn} position={[0, -0.03, -20]} receiveShadow>
        <meshStandardMaterial color={palette.ground} roughness={1} />
      </mesh>
      {/* the horizon */}
      <mesh geometry={geo.roofline}>
        <meshStandardMaterial color={stone} roughness={1} />
      </mesh>
      {/* the sun's disc (the moon's at dusk): not fogged, so it stays a clean shape in the haze */}
      <mesh position={dusk ? [26, 14, -50] : [-30, 7, -50]}>
        <circleGeometry args={[dusk ? 1.6 : 2.6, 40]} />
        <meshBasicMaterial color={dusk ? palette.moon : palette.sun} fog={false} />
      </mesh>
      {!phone && <points ref={motes} geometry={moteGeo} material={moteMat} position={[0, 0, 0]} frustumCulled={false} />}
    </group>
  );
}
