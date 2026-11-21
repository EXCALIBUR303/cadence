/**
 * OKLCH → sRGB and WCAG contrast maths. One source of truth: the app (theme engine)
 * and `scripts/check-contrast.mjs` both import this file. Keep it dependency-free and
 * free of non-erasable TypeScript syntax (enums, namespaces) so Node can run it as-is.
 */

/** Linear-light sRGB, each channel 0–1, plus whether the colour was inside the sRGB gamut before clamping. */
export type LinearRgb = [number, number, number, boolean];

/** `oklch(L C H [/ a])` → linear sRGB (clamped). Returns null when the string isn't an oklch() colour. */
export function oklchToLinear(str: string): LinearRgb | null {
  const m = str.match(/oklch\(\s*([\d.]+)\s+([\d.]+)\s+([\d.]+)/);
  if (!m) return null;
  return oklchValuesToLinear(+m[1], +m[2], +m[3]);
}

export function oklchValuesToLinear(L: number, C: number, hDeg: number): LinearRgb {
  const h = (hDeg * Math.PI) / 180;
  const a = C * Math.cos(h);
  const b = C * Math.sin(h);
  const l_ = L + 0.3963377774 * a + 0.2158037573 * b;
  const m_ = L - 0.1055613458 * a - 0.0638541728 * b;
  const s_ = L - 0.0894841775 * a - 1.291485548 * b;
  const [l, mm, s] = [l_ ** 3, m_ ** 3, s_ ** 3];
  const rgb = [
    4.0767416621 * l - 3.3077115913 * mm + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * mm - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * mm + 1.707614701 * s,
  ];
  const inGamut = rgb.every((c) => c >= -0.001 && c <= 1.001);
  const clamped = rgb.map((c) => Math.min(1, Math.max(0, c)));
  return [clamped[0], clamped[1], clamped[2], inGamut];
}

/** Relative luminance of `#rrggbb` or `oklch(...)`. */
export function luminance(str: string): number {
  const hex = str.match(/^#([0-9a-f]{6})$/i);
  let rgb: number[];
  if (hex) {
    const n = parseInt(hex[1], 16);
    rgb = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => {
      const s = c / 255;
      return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    });
  } else {
    const r = oklchToLinear(str);
    if (!r) throw new Error("cannot parse " + str);
    rgb = r.slice(0, 3) as number[];
  }
  return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
}

/** WCAG contrast ratio between two colours (1–21). */
export function contrastRatio(a: string, b: string): number {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}

const encode = (c: number) => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);

function linearOf(str: string): number[] {
  const hex = str.match(/^#([0-9a-f]{6})$/i);
  if (hex) {
    const n = parseInt(hex[1], 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => {
      const s = c / 255;
      return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    });
  }
  const r = oklchToLinear(str);
  if (!r) throw new Error("cannot parse " + str);
  return r.slice(0, 3) as number[];
}

/**
 * `fg` at `alpha` laid over `bg`, as the browser composites it (in gamma-encoded sRGB), returned
 * as `#rrggbb`. This is what a pixel of a translucent decoration looks like on the page.
 */
export function compositeOver(fg: string, alpha: number, bg: string): string {
  const f = linearOf(fg).map(encode);
  const b = linearOf(bg).map(encode);
  return (
    "#" +
    f
      .map((v, i) => Math.round(Math.min(1, Math.max(0, v * alpha + b[i] * (1 - alpha))) * 255).toString(16).padStart(2, "0"))
      .join("")
  );
}
