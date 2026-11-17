import type { PDFDocumentProxy } from "pdfjs-dist";
import { PdfReadError, loadPdfjs } from "@/lib/materials/pdf";
import type { PageSize } from "./pages";

export type { PDFDocumentProxy };

export interface OpenPdf {
  doc: PDFDocumentProxy;
  /** Real page sizes, filled in batches; until then every page is assumed to be page 1's size. */
  firstSize: PageSize;
  close: () => void;
}

/** Open a stored PDF for viewing. Client only. */
export async function openPdf(blob: Blob): Promise<OpenPdf> {
  const pdfjs = await loadPdfjs();
  const data = new Uint8Array(await blob.arrayBuffer());
  const task = pdfjs.getDocument({ data });
  let doc: PDFDocumentProxy;
  try {
    doc = await task.promise;
  } catch (e) {
    void task.destroy();
    const name = e instanceof Error ? e.name : "";
    if (name === "PasswordException") throw new PdfReadError("This PDF is password-protected.");
    throw new PdfReadError("This file isn't a readable PDF.");
  }
  const first = await doc.getPage(1);
  const vp = first.getViewport({ scale: 1 });
  return { doc, firstSize: { width: vp.width, height: vp.height }, close: () => void task.destroy() };
}

/** Read every page's size (points), 24 at a time so a 600-page book doesn't stall the worker queue. */
export async function readPageSizes(doc: PDFDocumentProxy, signal: { cancelled: boolean }): Promise<PageSize[] | null> {
  const out: PageSize[] = new Array(doc.numPages);
  const BATCH = 24;
  for (let start = 1; start <= doc.numPages; start += BATCH) {
    if (signal.cancelled) return null;
    const batch: Promise<void>[] = [];
    for (let p = start; p < start + BATCH && p <= doc.numPages; p++) {
      batch.push(
        doc.getPage(p).then((page) => {
          const vp = page.getViewport({ scale: 1 });
          out[p - 1] = { width: vp.width, height: vp.height };
        }),
      );
    }
    await Promise.all(batch);
  }
  return out;
}
