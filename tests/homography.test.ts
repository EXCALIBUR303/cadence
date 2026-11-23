import { describe, expect, it } from "vitest";
import { applyHomography, isConvexQuad, quadToMatrix3d, rectQuad, solveHomography, type Quad } from "@/lib/schedule/homography";

const near = (a: { x: number; y: number }, b: { x: number; y: number }, eps = 1e-6) => {
  expect(a.x).toBeCloseTo(b.x, 6);
  expect(a.y).toBeCloseTo(b.y, 6);
  return Math.hypot(a.x - b.x, a.y - b.y) < eps;
};

/** Apply a CSS matrix3d string (column-major) to a 2D point, as the browser does. */
function applyMatrix3d(css: string, x: number, y: number) {
  const m = css.slice("matrix3d(".length, -1).split(",").map(Number);
  const X = m[0] * x + m[4] * y + m[12];
  const Y = m[1] * x + m[5] * y + m[13];
  const W = m[3] * x + m[7] * y + m[15];
  return { x: X / W, y: Y / W };
}

describe("homography", () => {
  const skewed: Quad = [
    { x: 40, y: 22 },
    { x: 610, y: 5 },
    { x: 650, y: 470 },
    { x: 10, y: 430 },
  ];

  it("maps the four corners exactly", () => {
    const src = rectQuad(400, 300);
    const H = solveHomography(src, skewed)!;
    src.forEach((p, i) => near(applyHomography(H, p), skewed[i]));
  });

  it("is the identity for a rectangle onto itself, and a plain scale-and-shift for a moved rectangle", () => {
    const H = solveHomography(rectQuad(400, 300), rectQuad(400, 300))!;
    near(applyHomography(H, { x: 123, y: 45 }), { x: 123, y: 45 });
    const S = solveHomography(rectQuad(400, 300), rectQuad(800, 600, 10, 20))!;
    near(applyHomography(S, { x: 200, y: 150 }), { x: 410, y: 320 }); // the centre goes to the centre
    expect(S[6]).toBeCloseTo(0, 12); // no perspective
    expect(S[7]).toBeCloseTo(0, 12);
  });

  it("keeps straight lines straight: the photo's centre lands where its diagonals cross", () => {
    const H = solveHomography(rectQuad(400, 300), skewed)!;
    const c = applyHomography(H, { x: 200, y: 150 });
    // intersection of the diagonals TL–BR and TR–BL
    const [a, b, cc, d] = skewed;
    const den = (a.x - cc.x) * (b.y - d.y) - (a.y - cc.y) * (b.x - d.x);
    const t = ((a.x - b.x) * (b.y - d.y) - (a.y - b.y) * (b.x - d.x)) / den;
    near(c, { x: a.x + t * (cc.x - a.x), y: a.y + t * (cc.y - a.y) });
  });

  it("writes a matrix3d that puts the element's corners on the quad", () => {
    const css = quadToMatrix3d(400, 300, skewed)!;
    expect(css.startsWith("matrix3d(")).toBe(true);
    rectQuad(400, 300).forEach((p, i) => near(applyMatrix3d(css, p.x, p.y), skewed[i]));
  });

  it("refuses shapes no photo can take", () => {
    const line: Quad = [
      { x: 0, y: 0 },
      { x: 1, y: 1 },
      { x: 2, y: 2 },
      { x: 3, y: 3 },
    ];
    expect(solveHomography(rectQuad(1, 1), line)).toBeNull();
    expect(isConvexQuad(skewed)).toBe(true);
    const crossed: Quad = [skewed[0], skewed[2], skewed[1], skewed[3]];
    expect(isConvexQuad(crossed)).toBe(false);
    const dented: Quad = [skewed[0], { x: 300, y: 300 }, skewed[2], skewed[3]];
    expect(isConvexQuad(dented)).toBe(false);
  });
});
