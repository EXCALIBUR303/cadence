import type { PDFDocumentProxy } from "pdfjs-dist";

/**
 * Page thumbnails for the rail, drawn with pdf.js and kept in memory only (PLAN_V2 §3.5): an
 * object URL per page, per material. The last two materials are kept; older ones are released.
 */
const KEEP = 2;
const cache = new Map<string, Map<number, string>>();

export function thumbCache(key: string): Map<number, string> {
  let pages = cache.get(key);
  if (pages) cache.delete(key);
  else pages = new Map();
  cache.set(key, pages); // most recent last
  while (cache.size > KEEP) {
    const [oldest, urls] = cache.entries().next().value as [string, Map<number, string>];
    for (const url of urls.values()) if (url) URL.revokeObjectURL(url);
    cache.delete(oldest);
  }
  return pages;
}

/** Draw one page `cssWidth` CSS px wide (sharp on the device's screen) and return it as an image URL. */
export async function renderThumb(doc: PDFDocumentProxy, page: number, cssWidth: number, dpr: number): Promise<string> {
  const p = await doc.getPage(page);
  const base = p.getViewport({ scale: 1 });
  const viewport = p.getViewport({ scale: (cssWidth * dpr) / base.width });
  const canvas = document.createElement("canvas");
  canvas.width = Math.floor(viewport.width);
  canvas.height = Math.floor(viewport.height);
  await p.render({ canvas, viewport }).promise;
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.82));
  canvas.width = 0; // let the bitmap go now rather than at the next GC
  if (!blob) throw new Error("thumbnail encode failed");
  return URL.createObjectURL(blob);
}
