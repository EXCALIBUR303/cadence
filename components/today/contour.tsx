import { memo } from "react";

/** 32-bit FNV-1a, so the same subject id always grows the same terrain. */
function hash(str: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** mulberry32: a tiny seeded PRNG. */
function rng(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const CONTOUR_VIEWBOX = { w: 480, h: 96 };
const cache = new Map<string, string[]>();

/**
 * A subject's own topographic texture: 12-24 closed, smooth rings around a seeded
 * centre, each wobbled by a few seeded harmonics, as `d` strings in a 480 x 96 box.
 * Pure and memoised: the same id gives the same paths on every render and every visit.
 */
export function contourPaths(id: string): string[] {
  const hit = cache.get(id);
  if (hit) return hit;
  const rand = rng(hash(id));
  const rings = 12 + Math.floor(rand() * 13); // 12..24
  const cx = CONTOUR_VIEWBOX.w * (0.55 + rand() * 0.4);
  const cy = CONTOUR_VIEWBOX.h * (0.25 + rand() * 0.5);
  // 3 low harmonics shared by every ring give the rings a family resemblance
  const harmonics = [2, 3, 5].map((k) => ({ k, amp: 0.05 + rand() * 0.1, phase: rand() * Math.PI * 2 }));
  const squash = 0.35 + rand() * 0.25; // rows are wide: flatten the terrain vertically
  const step = 11 + rand() * 4;
  const paths: string[] = [];
  const N = 36;
  for (let r = 1; r <= rings; r++) {
    const base = r * step;
    const pts: [number, number][] = [];
    for (let i = 0; i < N; i++) {
      const th = (i / N) * Math.PI * 2;
      let wob = 1;
      for (const h of harmonics) wob += h.amp * Math.sin(h.k * th + h.phase + r * 0.12);
      const rad = base * wob;
      pts.push([cx + Math.cos(th) * rad, cy + Math.sin(th) * rad * squash]);
    }
    // closed Catmull-Rom spline as cubic Béziers
    let d = `M${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`;
    for (let i = 0; i < N; i++) {
      const p0 = pts[(i - 1 + N) % N];
      const p1 = pts[i];
      const p2 = pts[(i + 1) % N];
      const p3 = pts[(i + 2) % N];
      const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
      const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
      d += `C${c1[0].toFixed(1)} ${c1[1].toFixed(1)} ${c2[0].toFixed(1)} ${c2[1].toFixed(1)} ${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`;
    }
    paths.push(d + "Z");
  }
  cache.set(id, paths);
  return paths;
}

/** Decorative: hidden from assistive tech, painted in the surrounding text colour. */
export const Contour = memo(function Contour({ id, className = "" }: { id: string; className?: string }) {
  return (
    <svg
      aria-hidden
      className={`pointer-events-none absolute inset-0 h-full w-full ${className}`}
      viewBox={`0 0 ${CONTOUR_VIEWBOX.w} ${CONTOUR_VIEWBOX.h}`}
      preserveAspectRatio="xMaxYMid slice"
      fill="none"
      stroke="currentColor"
      strokeWidth="0.9"
      vectorEffect="non-scaling-stroke"
    >
      {contourPaths(id).map((d, i) => (
        <path key={i} d={d} vectorEffect="non-scaling-stroke" />
      ))}
    </svg>
  );
});
