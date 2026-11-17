"use client";

import { useRef } from "react";
import { fitTrace, panTrace, resizeTrace, zoomTrace, type TraceTransform } from "@/lib/schedule/trace";

/**
 * The timetable photo behind the week grid. Locked and see-through while painting;
 * in Align mode it can be dragged onto the grid, resized from the bottom-right handle
 * (Shift stretches freely), zoomed with ⌘/Ctrl + scroll, or nudged with the keyboard.
 */
export function TraceLayer({
  url,
  transform,
  gridWidth,
  aligning,
  onChange,
}: {
  url: string;
  transform: TraceTransform;
  /** px width of the day columns area; all transform lengths are fractions of it */
  gridWidth: number;
  aligning: boolean;
  onChange: (t: TraceTransform) => void;
}) {
  const drag = useRef<{ kind: "pan" | "resize"; x: number; y: number; start: TraceTransform } | null>(null);
  const px = (f: number) => f * gridWidth;

  const begin = (e: React.PointerEvent, kind: "pan" | "resize") => {
    if (!aligning || e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { kind, x: e.clientX, y: e.clientY, start: transform };
  };
  const move = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const dx = e.clientX - d.x;
    const dy = e.clientY - d.y;
    onChange(d.kind === "pan" ? panTrace(d.start, dx, dy, gridWidth) : resizeTrace(d.start, dx, dy, gridWidth, !e.shiftKey));
  };
  const end = () => {
    drag.current = null;
  };

  const onWheel = (e: React.WheelEvent) => {
    if (!aligning || !(e.metaKey || e.ctrlKey)) return;
    e.preventDefault();
    const box = e.currentTarget.parentElement?.getBoundingClientRect();
    if (!box) return;
    onChange(zoomTrace(transform, e.deltaY < 0 ? 1.04 : 1 / 1.04, e.clientX - box.left, e.clientY - box.top, gridWidth));
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (!aligning) return;
    const step = e.shiftKey ? 12 : 3;
    const k = e.key;
    if (k === "ArrowLeft") onChange(panTrace(transform, -step, 0, gridWidth));
    else if (k === "ArrowRight") onChange(panTrace(transform, step, 0, gridWidth));
    else if (k === "ArrowUp") onChange(panTrace(transform, 0, -step, gridWidth));
    else if (k === "ArrowDown") onChange(panTrace(transform, 0, step, gridWidth));
    else if (k === "+" || k === "=") onChange(zoomTrace(transform, 1.03, 0, 0, gridWidth));
    else if (k === "-") onChange(zoomTrace(transform, 1 / 1.03, 0, 0, gridWidth));
    else if (k === "0") onChange(fitTrace(transform.h / transform.w));
    else return;
    e.preventDefault();
  };

  return (
    <div
      className="absolute inset-0"
      style={{ pointerEvents: "none", overflow: aligning ? "visible" : "hidden", zIndex: aligning ? 5 : 0 }}
      aria-hidden={!aligning}
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- local blob URL */}
      <img
        src={url}
        alt={aligning ? "Your timetable photo. Drag to move it onto the grid." : ""}
        tabIndex={aligning ? 0 : -1}
        draggable={false}
        onPointerDown={(e) => begin(e, "pan")}
        onPointerMove={move}
        onPointerUp={end}
        onPointerCancel={end}
        onWheel={onWheel}
        onKeyDown={onKeyDown}
        className="absolute max-w-none select-none"
        style={{
          left: px(transform.x),
          top: px(transform.y),
          width: px(transform.w),
          height: px(transform.h),
          opacity: transform.opacity,
          pointerEvents: aligning ? "auto" : "none",
          cursor: aligning ? "grab" : "default",
          touchAction: "none",
          outline: aligning ? "2px dashed var(--accent)" : "none",
          outlineOffset: -1,
        }}
      />
      {aligning && (
        <button
          type="button"
          aria-label="Resize photo. Drag; hold Shift to stretch."
          onPointerDown={(e) => begin(e, "resize")}
          onPointerMove={move}
          onPointerUp={end}
          onPointerCancel={end}
          className="absolute grid size-6 place-items-center rounded-pill border-2 border-accent bg-bg"
          style={{ left: px(transform.x + transform.w) - 12, top: px(transform.y + transform.h) - 12, pointerEvents: "auto", cursor: "nwse-resize", touchAction: "none" }}
        >
          <span className="size-1.5 rounded-pill bg-accent" aria-hidden />
        </button>
      )}
    </div>
  );
}
