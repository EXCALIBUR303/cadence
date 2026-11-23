/**
 * Straighten the aligned timetable photo before it's read (stage 11). The student has already
 * told us where the photo sits on the week grid (its four corners), so the photo can be redrawn
 * square in grid space: perspective and tilt undone, and the timetable's ruled lines exactly on
 * the grid's lines, where they can be painted out. OCR reads boxed tables badly (the rules
 * swallow the words next to them); a straightened, unruled page of words it reads well. Only the
 * grid's area is drawn, so the printed day headers, time column and title fall away too. Pure.
 */
import { applyHomography, type Homography } from "./homography";

export interface Gray {
  width: number;
  height: number;
  /** one byte per pixel, 0 black … 255 white */
  data: Uint8ClampedArray;
}

/** RGBA → gray (Rec. 601 luma). */
export function toGray(rgba: Uint8ClampedArray, width: number, height: number): Gray {
  const data = new Uint8ClampedArray(width * height);
  for (let i = 0, j = 0; j < data.length; i += 4, j++) data[j] = (rgba[i] * 299 + rgba[i + 1] * 587 + rgba[i + 2] * 114) / 1000;
  return { width, height, data };
}

/**
 * Redraw `photo` in grid space at `scale` output px per grid px. `gridToPhoto` takes a grid px
 * point to the photo's own px. Outside the photo is white. Bilinear sampling.
 */
export function rectify(photo: Gray, gridToPhoto: Homography, grid: { width: number; height: number }, scale: number): Gray {
  const width = Math.max(1, Math.round(grid.width * scale));
  const height = Math.max(1, Math.round(grid.height * scale));
  const out = new Uint8ClampedArray(width * height).fill(255);
  const { data: src, width: sw, height: sh } = photo;
  for (let v = 0; v < height; v++) {
    for (let u = 0; u < width; u++) {
      const p = applyHomography(gridToPhoto, { x: (u + 0.5) / scale, y: (v + 0.5) / scale });
      const x = p.x - 0.5;
      const y = p.y - 0.5;
      if (!(x >= 0 && y >= 0 && x <= sw - 1 && y <= sh - 1)) continue;
      const x0 = Math.floor(x);
      const y0 = Math.floor(y);
      const x1 = Math.min(sw - 1, x0 + 1);
      const y1 = Math.min(sh - 1, y0 + 1);
      const fx = x - x0;
      const fy = y - y0;
      const top = src[y0 * sw + x0] * (1 - fx) + src[y0 * sw + x1] * fx;
      const bottom = src[y1 * sw + x0] * (1 - fx) + src[y1 * sw + x1] * fx;
      out[v * width + u] = top * (1 - fy) + bottom * fy;
    }
  }
  return { width, height, data: out };
}

/**
 * Paint the grid's lines out (white), `band` grid px either side: the timetable's own rules sit
 * there once the photo is aligned. Mutates and returns `img`.
 */
export function eraseGridLines(img: Gray, grid: { cols: number; rowH: number }, scale: number, band = 4): Gray {
  const colW = img.width / scale / Math.max(1, grid.cols);
  const half = Math.max(1, Math.round(band * scale));
  const { width, height, data } = img;
  for (let k = 0; k <= grid.cols; k++) {
    const cx = Math.round(k * colW * scale);
    for (let x = Math.max(0, cx - half); x <= Math.min(width - 1, cx + half); x++) for (let y = 0; y < height; y++) data[y * width + x] = 255;
  }
  for (let yLine = 0; yLine <= height + 1; yLine += grid.rowH * scale) {
    const cy = Math.round(yLine);
    for (let y = Math.max(0, cy - half); y <= Math.min(height - 1, cy + half); y++) data.fill(255, y * width, (y + 1) * width);
  }
  return img;
}

/** Gray → RGBA, for a canvas. */
export function toRgba(img: Gray): Uint8ClampedArray<ArrayBuffer> {
  const out = new Uint8ClampedArray(img.width * img.height * 4);
  for (let j = 0, i = 0; j < img.data.length; j++, i += 4) {
    out[i] = out[i + 1] = out[i + 2] = img.data[j];
    out[i + 3] = 255;
  }
  return out;
}

/**
 * Each grid cell's shade (0 black … 255 white) on the straightened page, as `[column][row]`: the
 * median of the cell's middle, so its text (a minority of its pixels) and its rules don't count.
 * A printed class block is usually tinted, so an empty cell with the same tint as the class above
 * it is that class carrying on (a two-hour lab).
 */
export function cellShades(img: Gray, grid: { cols: number; rowH: number }, scale: number): number[][] {
  const colW = img.width / Math.max(1, grid.cols);
  const rowH = grid.rowH * scale;
  const rows = Math.max(1, Math.round(img.height / rowH));
  const hist = new Uint32Array(256);
  const out: number[][] = [];
  for (let c = 0; c < grid.cols; c++) {
    const col: number[] = [];
    for (let r = 0; r < rows; r++) {
      hist.fill(0);
      const x0 = Math.round(c * colW + colW * 0.1);
      const x1 = Math.round((c + 1) * colW - colW * 0.1);
      const y0 = Math.round(r * rowH + rowH * 0.15);
      const y1 = Math.min(img.height, Math.round((r + 1) * rowH - rowH * 0.15));
      let n = 0;
      for (let y = y0; y < y1; y += 2)
        for (let x = x0; x < x1; x += 2) {
          hist[img.data[y * img.width + x]]++;
          n++;
        }
      let median = 255;
      for (let v = 0, seen = 0; v < 256; v++) {
        seen += hist[v];
        if (seen * 2 >= n) {
          median = v;
          break;
        }
      }
      col.push(n ? median : 255);
    }
    out.push(col);
  }
  return out;
}
