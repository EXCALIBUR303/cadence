import type { PDFDocumentProxy } from "pdfjs-dist";
import { buildPageText, scanOrder, type PageText, type TextItemLite } from "./pdf-search";

/**
 * Page text for ⌘F, read from pdf.js on demand and kept in memory per material (never stored):
 * reopening the search, or the same PDF later in the visit, doesn't read it again. The last few
 * materials are kept.
 */
const KEEP = 4;
const cache = new Map<string, Map<number, PageText>>();

export function pageTexts(key: string): Map<number, PageText> {
  let pages = cache.get(key);
  if (pages) {
    cache.delete(key); // most recent last
  } else {
    pages = new Map();
  }
  cache.set(key, pages);
  while (cache.size > KEEP) cache.delete(cache.keys().next().value as string);
  return pages;
}

/** Read one page's text, folded and mapped for ⌘F. */
export async function readPageText(doc: PDFDocumentProxy, page: number): Promise<PageText> {
  return buildPageText(page, await readPageItems(doc, page));
}

/** One page's text items with their tops (points from the top of the page). */
export async function readPageItems(doc: PDFDocumentProxy, page: number): Promise<TextItemLite[]> {
  const p = await doc.getPage(page);
  const [content, vp] = [await p.getTextContent(), p.getViewport({ scale: 1 })];
  const items: TextItemLite[] = [];
  for (const it of content.items) {
    if (!("str" in it)) continue; // marked-content markers (not asked for, but typed in)
    const [, , c, d, e, f] = it.transform as number[];
    const [, baseline] = vp.convertToViewportPoint(e, f);
    items.push({ str: it.str, hasEOL: it.hasEOL, top: Math.max(0, baseline - Math.hypot(c, d)) });
  }
  return items;
}

type Idle = (cb: () => void) => number;
export const idle: Idle =
  typeof window !== "undefined" && "requestIdleCallback" in window
    ? (cb) => window.requestIdleCallback(cb, { timeout: 120 })
    : (cb) => window.setTimeout(cb, 16);
export const cancelIdle = (id: number) => {
  if (typeof window !== "undefined" && "cancelIdleCallback" in window) window.cancelIdleCallback(id);
  else clearTimeout(id);
};

/**
 * Read every page not cached yet: the reading page and the nine after it at once, then the rest
 * in idle-time chunks of ten. `onChunk` runs after each chunk with how many pages are now read.
 * Returns a cancel function (the search closed, or the PDF did).
 */
export function scanPages(
  doc: PDFDocumentProxy,
  pages: Map<number, PageText>,
  from: number,
  onChunk: (read: number) => void,
): () => void {
  const chunks = scanOrder(doc.numPages, from).map((c) => c.filter((p) => !pages.has(p)));
  let cancelled = false;
  let handle = 0;
  const run = async (i: number) => {
    if (cancelled) return;
    if (i >= chunks.length) return;
    const read = await Promise.allSettled(chunks[i].map((p) => readPageText(doc, p)));
    if (cancelled) return; // closed meanwhile (a closed document rejects every read)
    // a page that can't be read counts as read with no text, so the search still finishes
    read.forEach((r, k) => pages.set(chunks[i][k], r.status === "fulfilled" ? r.value : buildPageText(chunks[i][k], [])));
    onChunk(pages.size);
    if (i + 1 < chunks.length) handle = idle(() => void run(i + 1));
  };
  void run(0);
  return () => {
    cancelled = true;
    cancelIdle(handle);
  };
}
