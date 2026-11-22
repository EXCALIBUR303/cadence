"use client";

import { motion } from "motion/react";
import { useId, useRef, useState } from "react";
import { DRAWER_DEFAULT, DRAWER_MAX, DRAWER_MIN, DRAWER_STEP, clampDrawer } from "@/lib/study/layout";
import { useSurface } from "@/lib/surfaces";

export const NOTES_DRAWER_ID = "study-notes-drawer";

/**
 * The notes drawer in PDF-only layout (PLAN_V2 §3.4): a sheet on the right edge that holds the
 * one notes editor while the PDF stays full width behind it. ⌘J or the top-bar button opens
 * and closes it.
 *
 * Not a Radix Dialog, although the plan suggested one. The drawer is non-modal (you read the
 * PDF and type beside it), so Radix would bring only its Escape handling, and that runs in the
 * capture phase: it would close the drawer before the editor's "/" and "@" menus see the key.
 * Here Escape closes the drawer only when no menu or field inside it was there to take it.
 *
 * The parent mounts this inside <AnimatePresence>: it slides in on the panel spring and out at
 * 70% of that. The parent also moves focus (into the editor on open, back to the PDF on close).
 */
export function NotesDrawer({
  width,
  narrow,
  top,
  page,
  onClose,
  onResize,
  children,
}: {
  /** remembered width in px; clamped to the window when shown */
  width: number;
  /** phones: nearly full width, no resize handle */
  narrow: boolean;
  /** room left for the top bar, which floats over the drawer's top edge */
  top: number;
  page: number;
  onClose: () => void;
  onResize: (width: number) => void;
  children: React.ReactNode;
}) {
  const surface = useSurface("drawer");
  const titleId = useId();
  const [live, setLive] = useState<number | null>(null);
  const shown = live ?? width;

  // ProseMirror marks every Escape as handled, so `defaultPrevented` says nothing. Instead look,
  // before the key reaches the editor, at whether a "/" or "@" menu is open or the key is going
  // to a field (the math popover's LaTeX box): those take this Escape, the next one closes.
  const escapeTaken = useRef(false);
  const onKeyDownCapture = (e: React.KeyboardEvent<HTMLElement>) => {
    if (e.key !== "Escape") return;
    const target = e.target as HTMLElement;
    escapeTaken.current = !!e.currentTarget.querySelector('[role="listbox"]') || !!target.closest("input, textarea, select");
  };
  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key !== "Escape" || escapeTaken.current) return;
    e.preventDefault();
    onClose();
  };

  return (
    <motion.aside
      id={NOTES_DRAWER_ID}
      aria-labelledby={titleId}
      {...surface.panel}
      // at rest, no transform at all: a transformed drawer would become the containing block of
      // the editor's `position: fixed` menus and push them off by its own left edge
      transformTemplate={({ x }, generated) => (parseFloat(String(x)) === 0 ? "none" : generated)}
      onKeyDownCapture={onKeyDownCapture}
      onKeyDown={onKeyDown}
      className="absolute inset-y-0 right-0 z-[25] flex border-l border-border bg-bg shadow-elev-3"
      style={{ width: narrow ? "calc(100vw - 40px)" : `clamp(${DRAWER_MIN}px, ${shown}px, 60vw)` }}
    >
      {!narrow && <ResizeHandle width={shown} onLive={setLive} onCommit={(w) => (setLive(null), onResize(w))} />}

      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex shrink-0 items-center justify-between gap-3 px-6 pb-2 sm:px-8" style={{ paddingTop: top + 12 }}>
          <h2 id={titleId} className="flex items-baseline gap-2 font-mono text-xs uppercase tracking-widest text-text-faint">
            Notes
            <span className="tabular normal-case tracking-normal" aria-hidden>
              · reading p.{page}
            </span>
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close notes (⌘J)"
            title="Close notes — ⌘J"
            className="grid size-8 place-items-center rounded-pill text-text-faint transition-colors hover:bg-surface-2 hover:text-text"
          >
            <span aria-hidden className="text-xs">
              ✕
            </span>
          </button>
        </div>
        <div className="relative min-h-0 flex-1 overflow-y-auto" style={{ overscrollBehavior: "contain" }}>
          <div className="px-6 pb-24 pt-4 sm:px-8">{children}</div>
        </div>
      </div>
    </motion.aside>
  );
}

/**
 * The drawer's left edge. Drag to resize; ←/→ step by 24 px (← widens, since the drawer grows
 * leftwards); double-click resets. The width is only saved when the drag ends.
 */
function ResizeHandle({ width, onLive, onCommit }: { width: number; onLive: (w: number | null) => void; onCommit: (w: number) => void }) {
  const drag = useRef<{ x: number; w: number; last: number } | null>(null);
  const fit = (w: number) => clampDrawer(w, window.innerWidth);
  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label="Resize notes. Arrow keys change the width; double-click resets it"
      aria-valuenow={fit(width)}
      aria-valuemin={DRAWER_MIN}
      aria-valuemax={DRAWER_MAX}
      tabIndex={0}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        e.preventDefault();
        e.currentTarget.setPointerCapture(e.pointerId);
        const w = fit(width);
        drag.current = { x: e.clientX, w, last: w };
      }}
      onPointerMove={(e) => {
        const d = drag.current;
        if (!d) return;
        d.last = fit(d.w + (d.x - e.clientX));
        onLive(d.last);
      }}
      onPointerUp={() => {
        const d = drag.current;
        drag.current = null;
        if (d && d.last !== d.w) onCommit(d.last);
        else if (d) onLive(null);
      }}
      onPointerCancel={() => {
        const d = drag.current;
        drag.current = null;
        if (d) onCommit(d.last);
      }}
      onDoubleClick={() => onCommit(fit(DRAWER_DEFAULT))}
      onKeyDown={(e) => {
        if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
        e.preventDefault();
        onCommit(fit(fit(width) + (e.key === "ArrowLeft" ? DRAWER_STEP : -DRAWER_STEP)));
      }}
      className="group absolute inset-y-0 -left-1 z-10 w-2 cursor-col-resize touch-none outline-none"
    >
      <span className="absolute inset-y-0 left-1/2 w-px -translate-x-1/2 transition-colors group-hover:bg-border-strong group-focus-visible:bg-accent" />
    </div>
  );
}
