/**
 * Projective maps for the timetable photo (PLAN_V2 §3.6): the photo is a rectangle, and the
 * four corners the student drags it to can be any convex quadrilateral (a photo taken at an
 * angle). The map between them is a homography, a 3×3 matrix found by solving 8 equations in
 * 8 unknowns, which CSS can apply as `matrix3d`. Pure and unit-tested.
 */

export interface Pt {
  x: number;
  y: number;
}

/** Corners in order: top-left, top-right, bottom-right, bottom-left. */
export type Quad = [Pt, Pt, Pt, Pt];

/** Row-major 3×3, with h[8] = 1: [a b c; d e f; g h 1]. */
export type Homography = [number, number, number, number, number, number, number, number, number];

/**
 * The homography H with H·src[i] = dst[i] for each corner. Returns null when there's no such
 * map (three corners in a line, or two on top of each other).
 */
export function solveHomography(src: Quad, dst: Quad): Homography | null {
  // For each pair (x, y) → (u, v):
  //   a x + b y + c − g x u − h y u = u
  //   d x + e y + f − g x v − h y v = v
  const A: number[][] = [];
  for (let i = 0; i < 4; i++) {
    const { x, y } = src[i];
    const { x: u, y: v } = dst[i];
    A.push([x, y, 1, 0, 0, 0, -x * u, -y * u, u]);
    A.push([0, 0, 0, x, y, 1, -x * v, -y * v, v]);
  }
  // Gaussian elimination with partial pivoting on the 8×9 augmented matrix
  for (let col = 0; col < 8; col++) {
    let pivot = col;
    for (let r = col + 1; r < 8; r++) if (Math.abs(A[r][col]) > Math.abs(A[pivot][col])) pivot = r;
    if (Math.abs(A[pivot][col]) < 1e-12) return null;
    [A[col], A[pivot]] = [A[pivot], A[col]];
    for (let r = 0; r < 8; r++) {
      if (r === col) continue;
      const f = A[r][col] / A[col][col];
      if (f === 0) continue;
      for (let c = col; c < 9; c++) A[r][c] -= f * A[col][c];
    }
  }
  const h = A.map((row, i) => row[8] / row[i]);
  if (h.some((n) => !Number.isFinite(n))) return null;
  return [h[0], h[1], h[2], h[3], h[4], h[5], h[6], h[7], 1];
}

/** Where H sends a point. */
export function applyHomography(H: Homography, p: Pt): Pt {
  const w = H[6] * p.x + H[7] * p.y + H[8];
  return { x: (H[0] * p.x + H[1] * p.y + H[2]) / w, y: (H[3] * p.x + H[4] * p.y + H[5]) / w };
}

/** The rectangle (0,0)–(w,h) as a quad. */
export const rectQuad = (w: number, h: number, x = 0, y = 0): Quad => [
  { x, y },
  { x: x + w, y },
  { x: x + w, y: y + h },
  { x, y: y + h },
];

/**
 * CSS `matrix3d` that draws an element of size `w`×`h` (with `transform-origin: 0 0`, placed at
 * its parent's origin) onto `corners`, in the parent's px. null when the corners can't be reached.
 */
export function quadToMatrix3d(w: number, h: number, corners: Quad): string | null {
  const H = solveHomography(rectQuad(w, h), corners);
  if (!H) return null;
  const [a, b, c, d, e, f, g, i, k] = H;
  // column-major 4×4, z passed through untouched
  return `matrix3d(${[a, d, 0, g, b, e, 0, i, 0, 0, 1, 0, c, f, 0, k].map((n) => +n.toPrecision(14)).join(",")})`;
}

/**
 * True when the corners, in order, make a convex shape that turns one way all round: what a
 * photo of a flat page can look like. A crossed or dented quad would turn the photo inside out.
 */
export function isConvexQuad(q: Quad): boolean {
  let sign = 0;
  for (let i = 0; i < 4; i++) {
    const a = q[i];
    const b = q[(i + 1) % 4];
    const c = q[(i + 2) % 4];
    const cross = (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x);
    if (Math.abs(cross) < 1e-9) return false;
    const s = Math.sign(cross);
    if (sign === 0) sign = s;
    else if (s !== sign) return false;
  }
  return true;
}
