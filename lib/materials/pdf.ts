/**
 * Client-only pdf.js helpers: page count and a page-1 thumbnail. pdf.js is imported
 * lazily so it never loads on the server or on screens that don't touch PDFs.
 */
export interface PdfInfo {
  pageCount: number;
  /** JPEG of page 1, or null if rendering failed (the PDF itself is still usable) */
  thumbnail: Blob | null;
}

export class PdfReadError extends Error {}

const THUMB_WIDTH = 360;

let ready: Promise<typeof import("pdfjs-dist")> | undefined;
/** Lazily load pdf.js (and point it at its worker) once per tab. */
export function loadPdfjs() {
  ready ??= import("pdfjs-dist").then((pdfjs) => {
    pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();
    return pdfjs;
  });
  return ready;
}

export async function readPdf(file: Blob): Promise<PdfInfo> {
  const pdfjs = await loadPdfjs();
  const data = new Uint8Array(await file.arrayBuffer());
  const task = pdfjs.getDocument({ data });
  let doc: Awaited<typeof task.promise>;
  try {
    doc = await task.promise;
  } catch (e) {
    void task.destroy();
    const name = e instanceof Error ? e.name : "";
    if (name === "PasswordException") throw new PdfReadError("This PDF is password-protected.");
    throw new PdfReadError("This file isn't a readable PDF.");
  }
  try {
    const pageCount = doc.numPages;
    let thumbnail: Blob | null = null;
    try {
      const page = await doc.getPage(1);
      const base = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({ scale: THUMB_WIDTH / base.width });
      const canvas = document.createElement("canvas");
      canvas.width = Math.floor(viewport.width);
      canvas.height = Math.floor(viewport.height);
      await page.render({ canvas, viewport }).promise;
      thumbnail = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.82));
      page.cleanup();
    } catch {
      thumbnail = null;
    }
    return { pageCount, thumbnail };
  } finally {
    void task.destroy();
  }
}
