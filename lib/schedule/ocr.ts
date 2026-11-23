/**
 * Client-only OCR for "Read the photo" (PLAN_V2 §3.7, stage 11). tesseract.js is imported only
 * when this runs, so it never lands in another page's bundle, and every file it needs comes from
 * this site's own `/ocr/` folder: the worker and wasm cores (copied from node_modules by
 * `scripts/copy-ocr.mjs`) and the English "fast" language file (committed). Nothing goes to a CDN
 * or a service.
 */
import { rectQuad, solveHomography, type Quad } from "./homography";
import type { OcrWord } from "./photo-read";
import { cellShades, eraseGridLines, rectify, toGray, toRgba } from "./rectify";

export const OCR_DIR = "/ocr";
export const LANGUAGE_FILE = `${OCR_DIR}/eng.traineddata.gz`;

export class OcrError extends Error {
  constructor(
    message: string,
    readonly kind: "language-missing" | "failed" | "cancelled",
  ) {
    super(message);
  }
}

export interface OcrProgress {
  /** "loading" while the reader starts (no position yet), then "reading" with the real progress */
  stage: "loading" | "reading";
  /** 0–1, how far the recognition has got (0 while loading) */
  progress: number;
}

export interface OcrResult {
  /** in grid px */
  words: OcrWord[];
  /** each grid cell's average shade, `[column][row]` (tinted class blocks show up here) */
  shades: number[][];
}

/** Where the photo sits: its corners on the grid (grid px), and the grid's lines. */
export interface OcrPlacement {
  corners: Quad;
  grid: { width: number; height: number; cols: number; rowH: number };
}

/** The straightened page is drawn with an hour this tall (tesseract likes text 30–50 px tall). */
const ROW_PX = 140;
const MAX_PIXELS = 8_000_000;

/**
 * Read the words off a photo. Throws OcrError: "language-missing" when the language file isn't
 * there, "cancelled" when `signal` aborts, "failed" otherwise.
 */
export async function readPhoto(src: string, place: OcrPlacement, onProgress: (p: OcrProgress) => void, signal?: AbortSignal): Promise<OcrResult> {
  const cancelled = () => new OcrError("Stopped.", "cancelled");
  onProgress({ stage: "loading", progress: 0 });

  // the language file first: it's the piece a fresh checkout or a stripped deploy can lack
  let head: Response;
  try {
    head = await fetch(LANGUAGE_FILE, { method: "HEAD", cache: "no-store", signal });
  } catch {
    if (signal?.aborted) throw cancelled();
    throw new OcrError("Couldn’t reach the photo reader’s files.", "failed");
  }
  if (!head.ok) throw new OcrError("The English language file for reading photos is missing (public/ocr/eng.traineddata.gz), so the photo can’t be read. Add the file and try again.", "language-missing");

  // straighten the photo onto the grid and paint the grid's lines out (`rectify.ts`)
  const bitmap = await loadBitmap(src);
  const photoCanvas = document.createElement("canvas");
  photoCanvas.width = bitmap.width;
  photoCanvas.height = bitmap.height;
  const pctx = photoCanvas.getContext("2d", { willReadFrequently: true });
  if (!pctx) throw new OcrError("Couldn’t prepare the photo.", "failed");
  pctx.drawImage(bitmap, 0, 0);
  const gridToPhoto = solveHomography(place.corners, rectQuad(bitmap.width, bitmap.height));
  bitmap.close();
  if (!gridToPhoto) throw new OcrError("The photo isn’t aligned yet: use Align photo, then read it.", "failed");
  const { grid } = place;
  const scale = Math.min(ROW_PX / grid.rowH, Math.sqrt(MAX_PIXELS / Math.max(1, grid.width * grid.height)));
  const gray = toGray(pctx.getImageData(0, 0, photoCanvas.width, photoCanvas.height).data, photoCanvas.width, photoCanvas.height);
  const page = eraseGridLines(rectify(gray, gridToPhoto, grid, scale), grid, scale);
  const shades = cellShades(page, grid, scale);
  const canvas = document.createElement("canvas");
  canvas.width = page.width;
  canvas.height = page.height;
  canvas.getContext("2d")!.putImageData(new ImageData(toRgba(page), page.width, page.height), 0, 0);
  if (signal?.aborted) throw cancelled();

  const { createWorker, OEM, PSM } = await import("tesseract.js");
  const origin = window.location.origin;
  let worker: Awaited<ReturnType<typeof createWorker>> | null = null;
  const stop = () => void worker?.terminate();
  signal?.addEventListener("abort", stop, { once: true });
  try {
    worker = await createWorker("eng", OEM.LSTM_ONLY, {
      workerPath: `${origin}${OCR_DIR}/worker.min.js`,
      corePath: `${origin}${OCR_DIR}/`,
      langPath: `${origin}${OCR_DIR}`,
      gzip: true,
      cacheMethod: "none",
      workerBlobURL: false,
      logger: (m) => {
        if (m.status === "recognizing text") onProgress({ stage: "reading", progress: Math.max(0, Math.min(1, m.progress)) });
      },
    });
    if (signal?.aborted) throw cancelled();
    // a timetable is sparse text in boxes, not paragraphs
    await worker.setParameters({ tessedit_pageseg_mode: PSM.SPARSE_TEXT, user_defined_dpi: "300" });
    const { data } = await worker.recognize(canvas, {}, { blocks: true, text: false });
    if (signal?.aborted) throw cancelled();
    onProgress({ stage: "reading", progress: 1 });
    const words: OcrWord[] = [];
    for (const b of data.blocks ?? [])
      for (const p of b.paragraphs)
        for (const l of p.lines)
          for (const w of l.words)
            words.push({ text: w.text, confidence: w.confidence, bbox: { x0: w.bbox.x0 / scale, y0: w.bbox.y0 / scale, x1: w.bbox.x1 / scale, y1: w.bbox.y1 / scale } });
    return { words, shades };
  } catch (e) {
    if (e instanceof OcrError) throw e;
    if (signal?.aborted) throw cancelled();
    throw new OcrError("Couldn’t read the photo.", "failed");
  } finally {
    signal?.removeEventListener("abort", stop);
    void worker?.terminate();
  }
}

async function loadBitmap(src: string): Promise<ImageBitmap> {
  try {
    const blob = await (await fetch(src)).blob();
    return await createImageBitmap(blob);
  } catch {
    throw new OcrError("Couldn’t open the photo.", "failed");
  }
}
