"use client";

import { memo, useEffect, useRef } from "react";
import type { Highlight } from "@/lib/db/types";
import { loadPdfjs } from "@/lib/materials/pdf";
import type { PDFDocumentProxy } from "@/lib/study/pdf-document";
import type { PageSize } from "@/lib/study/pages";

/**
 * One page of the virtualized column: a canvas (painted at `renderScale` × device
 * pixels), pdf.js's text layer for selection, and the stored highlights. The box is
 * sized by the live layout; the canvas bitmap follows `renderScale`, which only
 * settles once a resize stops, so dragging the divider just stretches the old bitmap.
 */
export const PdfPage = memo(function PdfPage({
  doc,
  pageNumber,
  size,
  top,
  width,
  height,
  scale,
  renderScale,
  dpr,
  highlights,
  flash,
}: {
  doc: PDFDocumentProxy;
  pageNumber: number;
  /** points */
  size: PageSize;
  top: number;
  width: number;
  height: number;
  /** live CSS px per point (drives the text layer via CSS) */
  scale: number;
  /** settled CSS px per point for the bitmap */
  renderScale: number;
  dpr: number;
  highlights: Highlight[];
  /** bumps when an anchor lands on this page, for a one-off outline */
  flash: number;
}) {
  const canvasHost = useRef<HTMLDivElement>(null);
  const painted = useRef(false);
  const textHost = useRef<HTMLDivElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);

  // ---- canvas: render into a fresh canvas and swap it in, so the old one stays visible meanwhile
  useEffect(() => {
    let cancelled = false;
    let task: { cancel: () => void; promise: Promise<unknown> } | undefined;
    void (async () => {
      const page = await doc.getPage(pageNumber);
      if (cancelled) return;
      const viewport = page.getViewport({ scale: renderScale * dpr });
      const canvas = document.createElement("canvas");
      canvas.width = Math.floor(viewport.width);
      canvas.height = Math.floor(viewport.height);
      canvas.className = "absolute inset-0 h-full w-full";
      canvas.setAttribute("aria-hidden", "true");
      task = page.render({ canvas, viewport });
      try {
        await task.promise;
      } catch {
        return; // cancelled or failed: keep whatever is showing
      }
      if (cancelled || !canvasHost.current) return;
      // the first bitmap of a page eases in (120 ms); later re-renders (zoom, resize) swap silently
      if (!painted.current) canvas.classList.add("pdf-canvas-in");
      painted.current = true;
      canvasHost.current.replaceChildren(canvas);
    })();
    return () => {
      cancelled = true;
      task?.cancel();
    };
  }, [doc, pageNumber, renderScale, dpr]);

  // ---- text layer: rendered once at scale 1; CSS (--total-scale-factor) scales it live
  useEffect(() => {
    let cancelled = false;
    let layer: { cancel: () => void } | undefined;
    void (async () => {
      const [pdfjs, page] = await Promise.all([loadPdfjs(), doc.getPage(pageNumber)]);
      if (cancelled || !textHost.current) return;
      const host = textHost.current;
      host.replaceChildren();
      const tl = new pdfjs.TextLayer({
        textContentSource: page.streamTextContent(),
        container: host,
        viewport: page.getViewport({ scale: 1 }),
      });
      layer = tl;
      try {
        await tl.render();
      } catch {
        return; /* cancelled */
      }
      if (cancelled) return;
      // pdf.js's trick: while selecting, an unselectable sheet covers the gaps between
      // spans, so a drag that starts or ends between lines doesn't select to the page end.
      const end = document.createElement("div");
      end.className = "endOfContent";
      host.append(end);
    })();
    return () => {
      cancelled = true;
      layer?.cancel();
    };
  }, [doc, pageNumber]);

  // ---- one-off outline when an anchor jumps here (feedback for a click, not ambient)
  useEffect(() => {
    if (!flash || !boxRef.current) return;
    const el = boxRef.current;
    el.dataset.flash = "on";
    const id = setTimeout(() => {
      delete el.dataset.flash;
    }, 900);
    return () => clearTimeout(id);
  }, [flash]);

  return (
    <div
      ref={boxRef}
      data-page={pageNumber}
      className="pdf-page absolute left-0 right-0 mx-auto bg-white shadow-elev-2"
      style={
        {
          top,
          width,
          height,
          "--total-scale-factor": scale,
          "--scale-round-x": "1px",
          "--scale-round-y": "1px",
        } as React.CSSProperties
      }
    >
      <div ref={canvasHost} className="pdf-canvas absolute inset-0" />
      <div className="pointer-events-none absolute inset-0" aria-hidden>
        {highlights.map((h) =>
          h.rects.map((r, i) => (
            <span
              key={`${h.id}-${i}`}
              className="pdf-highlight absolute"
              data-color={h.color}
              style={{
                left: `${(r.x / size.width) * 100}%`,
                top: `${(r.y / size.height) * 100}%`,
                width: `${(r.w / size.width) * 100}%`,
                height: `${(r.h / size.height) * 100}%`,
              }}
            />
          )),
        )}
      </div>
      <div ref={textHost} className="textLayer" onMouseDown={(e) => e.currentTarget.classList.add("selecting")} />
    </div>
  );
});
