"use client";

import { memo, useEffect, useRef, useState } from "react";
import type { Highlight } from "@/lib/db/types";
import { loadPdfjs } from "@/lib/materials/pdf";
import type { PDFDocumentProxy } from "@/lib/study/pdf-document";
import type { PageSize } from "@/lib/study/pages";
import type { PageMatch } from "@/lib/study/pdf-search";

/** A box as fractions of the page, so it stays put through zoom and resize. */
interface FracRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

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
  finds,
  findCurrent,
  findRing,
  findFading,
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
  /** ⌘F matches on this page, in reading order */
  finds: PageMatch[];
  /** index into `finds` of the current match, or -1 */
  findCurrent: number;
  /** bumps on every move between matches: replays the current match's ring */
  findRing: number;
  /** the search closed: the matches fade out */
  findFading: boolean;
}) {
  const canvasHost = useRef<HTMLDivElement>(null);
  const painted = useRef(false);
  const textHost = useRef<HTMLDivElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  // the text layer's spans, one per pdf.js text item (the same items ⌘F searched)
  const spans = useRef<HTMLElement[]>([]);
  const [textReady, setTextReady] = useState(0);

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
      spans.current = tl.textDivs;
      setTextReady((n) => n + 1);
    })();
    return () => {
      cancelled = true;
      layer?.cancel();
    };
  }, [doc, pageNumber]);

  // ---- ⌘F: measure each match over the text layer's own glyph boxes (nothing in the text
  // layer is changed), as fractions of the page. A frame later, so layout has settled.
  const [findRects, setFindRects] = useState<FracRect[][]>([]);
  useEffect(() => {
    const id = requestAnimationFrame(() => {
      const box = boxRef.current?.getBoundingClientRect();
      if (!box || finds.length === 0 || spans.current.length === 0) return setFindRects((r) => (r.length ? [] : r));
      setFindRects(finds.map((m) => measureMatch(m, spans.current, box)));
    });
    return () => cancelAnimationFrame(id);
  }, [finds, textReady]);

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
      {findRects.length > 0 && (
        <div className="pdf-find pointer-events-none absolute inset-0" data-fading={findFading || undefined} aria-hidden>
          {findRects.map((rects, i) =>
            rects.map((r, k) => <span key={`${i}-${k}`} className="pdf-find-hit" data-current={i === findCurrent || undefined} style={place(r)} />),
          )}
          {findRects[findCurrent]?.map((r, k) => (
            <span key={`ring-${findCurrent}-${findRing}-${k}`} className="pdf-find-ring" style={place(r)} />
          ))}
        </div>
      )}
      <div ref={textHost} className="textLayer" onMouseDown={(e) => e.currentTarget.classList.add("selecting")} />
    </div>
  );
});

const place = (r: FracRect): React.CSSProperties => ({
  left: `${r.x * 100}%`,
  top: `${r.y * 100}%`,
  width: `${r.w * 100}%`,
  height: `${r.h * 100}%`,
});

/** The boxes a match covers: a range over each span's text, measured as the browser lays it out. */
function measureMatch(m: PageMatch, spans: HTMLElement[], box: DOMRect): FracRect[] {
  const out: FracRect[] = [];
  for (const part of m.parts) {
    const node = spans[part.item]?.firstChild;
    if (!node || node.nodeType !== Node.TEXT_NODE) continue;
    const len = node.textContent?.length ?? 0;
    const range = document.createRange();
    range.setStart(node, Math.min(part.from, len));
    range.setEnd(node, Math.min(part.to, len));
    for (const c of range.getClientRects()) {
      if (c.width === 0 || c.height === 0) continue;
      out.push({ x: (c.left - box.left) / box.width, y: (c.top - box.top) / box.height, w: c.width / box.width, h: c.height / box.height });
    }
  }
  return out;
}
