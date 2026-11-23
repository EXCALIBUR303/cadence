"use client";

import { AnimatePresence, animate, frame, motion, motionValue, type MotionValue } from "motion/react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { springs } from "@/lib/motion";
import { quadToMatrix3d, type Pt, type Quad } from "@/lib/schedule/homography";
import { cornersPx, fitTrace, panTrace, placeCorner, snapOffset, snapPoint, zoomTrace, type GridLines, type TraceTransform } from "@/lib/schedule/trace";
import { useMotionAllowed } from "@/lib/use-motion-allowed";

const CORNER_NAMES = ["Top-left", "Top-right", "Bottom-right", "Bottom-left"] as const;

/**
 * The timetable photo behind the week grid (PLAN_V2 §3.6). Locked and see-through while
 * painting. In Align mode the photo can be dragged onto the grid, and each of its four corners
 * dragged onto the matching corner of the printed timetable, so a photo taken at an angle comes
 * out square. It is drawn onto its corners with a homography (`matrix3d`).
 *
 * Motion (PLAN_V2_MOTION §4): the corner handles pop out of the photo's centre when aligning
 * starts; while dragging, the grid's lines draw in over the photo, and a corner that comes
 * within 12 px of an intersection is pulled onto it with a little dip of its handle (hold
 * Alt/Option to place it freely). The corners are motion values and the matrix is recomputed
 * each frame, so every change (a snap, a nudge, a zoom) settles on a spring.
 */
export function TraceLayer({
  url,
  aspect,
  transform,
  gridWidth,
  grid,
  aligning,
  onChange,
  onPlane,
}: {
  url: string;
  /** the photo's height / width */
  aspect: number;
  transform: TraceTransform;
  /** px width of the day columns area; all transform lengths are fractions of it */
  gridWidth: number;
  /** the grid's lines, for snapping and for drawing over the photo while dragging */
  grid: GridLines;
  aligning: boolean;
  onChange: (t: TraceTransform) => void;
  /**
   * The photo's own plane: a box the photo's size (gridWidth wide), drawn with the same
   * perspective as the photo, for things that sit on it (the reading scan line, word boxes).
   */
  onPlane?: (el: HTMLDivElement | null) => void;
}) {
  const allowed = useMotionAllowed();
  const img = useRef<HTMLImageElement>(null);
  const plane = useRef<HTMLDivElement>(null);
  // the photo's own box: grid-wide, at its proportions; the homography takes it from there
  const W = gridWidth;
  const H = gridWidth * aspect;

  // ---- the corners, as motion values (px), and the matrix redrawn from them once per frame
  const [mv] = useState(() => cornersPx(transform, gridWidth).map((p) => ({ x: motionValue(p.x), y: motionValue(p.y) })));
  const quadNow = (): Quad => mv.map((c) => ({ x: c.x.get(), y: c.y.get() })) as Quad;
  const size = useRef({ W, H });
  useLayoutEffect(() => {
    size.current = { W, H };
    const draw = () => {
      const el = img.current;
      if (!el) return;
      const m = quadToMatrix3d(size.current.W, size.current.H, quadNow());
      if (!m) return;
      el.style.transform = m;
      if (plane.current) plane.current.style.transform = m;
    };
    draw();
    const unsubs = mv.flatMap((c) => [c.x.on("change", () => frame.render(draw)), c.y.on("change", () => frame.render(draw))]);
    return () => unsubs.forEach((u) => u());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [W, H]);

  // hand the plane out once it exists (a stable ref, so no churn on every render)
  useEffect(() => {
    onPlane?.(plane.current);
    return () => onPlane?.(null);
  }, [onPlane]);

  /** Move the corners to `to`: straight there, or on a spring. */
  const moveTo = (to: Quad, spring: boolean) => {
    to.forEach((p, i) => {
      if (spring && allowed) {
        animate(mv[i].x, p.x, springs.settle);
        animate(mv[i].y, p.y, springs.settle);
      } else {
        mv[i].x.jump(p.x);
        mv[i].y.jump(p.y);
      }
    });
  };

  // ---- follow the transform from outside (zoom buttons, keys, a new photo); a resize jumps
  const drag = useRef<{ kind: "pan" | number; x: number; y: number; start: TraceTransform; snapped: boolean; last: TraceTransform } | null>(null);
  const lastWidth = useRef(gridWidth);
  useEffect(() => {
    if (drag.current) return; // the drag drives the corners itself
    const resized = lastWidth.current !== gridWidth;
    lastWidth.current = gridWidth;
    moveTo(cornersPx(transform, gridWidth), !resized);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [transform, gridWidth]);

  // ---- dragging: the body pans all four corners, a handle moves one
  const [dragging, setDragging] = useState(false);
  const dips = useRef<Array<HTMLElement | null>>([]);
  const dip = (i: number) => {
    const el = dips.current[i];
    if (el && allowed) animate(el, { scale: [0.82, 1] }, { type: "spring", stiffness: 700, damping: 18 });
  };

  const begin = (e: React.PointerEvent, kind: "pan" | number) => {
    if (!aligning || e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { kind, x: e.clientX, y: e.clientY, start: transform, snapped: false, last: transform };
    setDragging(true);
  };
  const move = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const dx = e.clientX - d.x;
    const dy = e.clientY - d.y;
    const free = e.altKey;
    let next: TraceTransform;
    let snapped = false;
    if (d.kind === "pan") {
      next = panTrace(d.start, dx, dy, gridWidth);
      const pull = free ? null : snapOffset(cornersPx(next, gridWidth), grid);
      if (pull) {
        next = panTrace(next, pull.x, pull.y, gridWidth);
        snapped = true;
      }
    } else {
      const i = d.kind;
      const from = cornersPx(d.start, gridWidth)[i];
      let at: Pt = { x: from.x + dx, y: from.y + dy };
      const s = free ? null : snapPoint(at, grid);
      if (s) {
        at = s;
        snapped = true;
      }
      next = placeCorner(d.start, i, at.x, at.y, gridWidth);
      if (next === d.start && (dx !== 0 || dy !== 0)) return; // would fold the photo: stay put
    }
    // a snap engaging or letting go eases over; otherwise the corners follow the pointer exactly
    const springIt = snapped !== d.snapped;
    if (snapped && !d.snapped) {
      if (d.kind === "pan") [0, 1, 2, 3].forEach(dip);
      else dip(d.kind);
    }
    d.snapped = snapped;
    d.last = next;
    moveTo(cornersPx(next, gridWidth), springIt);
  };
  const end = () => {
    const d = drag.current;
    drag.current = null;
    setDragging(false);
    if (d && d.last !== d.start) onChange(d.last);
  };

  const onWheel = (e: React.WheelEvent) => {
    if (!aligning || !(e.metaKey || e.ctrlKey)) return;
    e.preventDefault();
    const box = e.currentTarget.closest("[data-trace-layer]")?.getBoundingClientRect();
    if (!box) return;
    onChange(zoomTrace(transform, e.deltaY < 0 ? 1.04 : 1 / 1.04, e.clientX - box.left, e.clientY - box.top, gridWidth));
  };

  // ---- keyboard: the photo pans, zooms (+/−) and resets (0); a focused corner nudges itself
  const onPhotoKey = (e: React.KeyboardEvent) => {
    if (!aligning) return;
    const step = e.shiftKey ? 12 : 3;
    const k = e.key;
    if (k === "ArrowLeft") onChange(panTrace(transform, -step, 0, gridWidth));
    else if (k === "ArrowRight") onChange(panTrace(transform, step, 0, gridWidth));
    else if (k === "ArrowUp") onChange(panTrace(transform, 0, -step, gridWidth));
    else if (k === "ArrowDown") onChange(panTrace(transform, 0, step, gridWidth));
    else if (k === "+" || k === "=") onChange(zoomTrace(transform, 1.03, 0, 0, gridWidth));
    else if (k === "-") onChange(zoomTrace(transform, 1 / 1.03, 0, 0, gridWidth));
    else if (k === "0") onChange(fitTrace(aspect, Infinity, transform.opacity));
    else return;
    e.preventDefault();
  };
  const onCornerKey = (e: React.KeyboardEvent, i: number) => {
    const step = e.shiftKey ? 12 : 3;
    const d = e.key === "ArrowLeft" ? [-step, 0] : e.key === "ArrowRight" ? [step, 0] : e.key === "ArrowUp" ? [0, -step] : e.key === "ArrowDown" ? [0, step] : null;
    if (!d) return;
    e.preventDefault();
    const p = cornersPx(transform, gridWidth)[i];
    onChange(placeCorner(transform, i, p.x + d[0], p.y + d[1], gridWidth));
  };

  const centre = cornersPx(transform, gridWidth).reduce((a, p) => ({ x: a.x + p.x / 4, y: a.y + p.y / 4 }), { x: 0, y: 0 });
  const at = cornersPx(transform, gridWidth);

  return (
    <div
      data-trace-layer
      className="absolute inset-0"
      style={{ pointerEvents: "none", overflow: aligning ? "visible" : "hidden", zIndex: aligning ? 5 : 0 }}
      aria-hidden={!aligning}
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- local blob URL */}
      <img
        ref={img}
        src={url}
        alt={aligning ? "Your timetable photo. Drag it onto the grid; arrow keys nudge it." : ""}
        tabIndex={aligning ? 0 : -1}
        draggable={false}
        onPointerDown={(e) => begin(e, "pan")}
        onPointerMove={move}
        onPointerUp={end}
        onPointerCancel={end}
        onWheel={onWheel}
        onKeyDown={onPhotoKey}
        className="absolute left-0 top-0 max-w-none select-none"
        style={{
          width: W,
          height: H,
          transformOrigin: "0 0",
          opacity: transform.opacity,
          pointerEvents: aligning ? "auto" : "none",
          cursor: aligning ? (dragging ? "grabbing" : "grab") : "default",
          touchAction: "none",
          outline: aligning ? "2px dashed var(--accent)" : "none",
          outlineOffset: -1,
        }}
      />

      <div
        ref={plane}
        data-photo-plane
        aria-hidden
        className="pointer-events-none absolute left-0 top-0"
        style={{ width: W, height: H, transformOrigin: "0 0" }}
      />

      {/* while dragging, the grid draws over the photo so its lines can be matched */}
      <AnimatePresence>
        {aligning && dragging && <GridOverlay grid={grid} allowed={allowed} />}
      </AnimatePresence>

      {aligning &&
        mv.map((c, i) => (
          <Handle
            key={i}
            index={i}
            x={c.x}
            y={c.y}
            from={{ x: centre.x - at[i].x, y: centre.y - at[i].y }}
            allowed={allowed}
            dipRef={(el) => {
              dips.current[i] = el;
            }}
            onPointerDown={(e) => begin(e, i)}
            onPointerMove={move}
            onPointerUp={end}
            onKeyDown={(e) => onCornerKey(e, i)}
          />
        ))}
    </div>
  );
}

/** One corner handle. It rides its corner's motion values and pops out of the photo's centre on entry. */
function Handle({
  index,
  x,
  y,
  from,
  allowed,
  dipRef,
  onPointerDown,
  onPointerMove,
  onPointerUp,
  onKeyDown,
}: {
  index: number;
  x: MotionValue<number>;
  y: MotionValue<number>;
  /** offset from this corner to the photo's centre, where it pops out from */
  from: Pt;
  allowed: boolean;
  dipRef: (el: HTMLElement | null) => void;
  onPointerDown: (e: React.PointerEvent) => void;
  onPointerMove: (e: React.PointerEvent) => void;
  onPointerUp: () => void;
  onKeyDown: (e: React.KeyboardEvent) => void;
}) {
  return (
    <motion.div className="absolute left-0 top-0" style={{ x, y }}>
      <motion.button
        type="button"
        data-corner={index}
        aria-label={`${CORNER_NAMES[index]} corner of the photo. Drag it onto the same corner of your timetable, or use the arrow keys.`}
        initial={allowed ? { x: from.x, y: from.y, scale: 0.4, opacity: 0 } : { opacity: 0 }}
        animate={{ x: 0, y: 0, scale: 1, opacity: 1 }}
        transition={allowed ? { ...springs.snappy, delay: index * 0.04 } : { duration: 0.12 }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onKeyDown={onKeyDown}
        className="absolute -left-3 -top-3 grid size-6 place-items-center"
        style={{ pointerEvents: "auto", cursor: "move", touchAction: "none" }}
      >
        <span ref={dipRef} className="grid size-6 place-items-center rounded-pill border-2 border-accent bg-bg shadow-elev-1">
          <span className="size-1.5 rounded-pill bg-accent" aria-hidden />
        </span>
      </motion.button>
    </motion.div>
  );
}

/** The grid's column and hour lines, drawn in (pathLength) over the photo while it's dragged. */
function GridOverlay({ grid, allowed }: { grid: GridLines; allowed: boolean }) {
  const colW = grid.width / Math.max(1, grid.cols);
  const rows = Math.round(grid.height / grid.rowH);
  const lines: Array<[number, number, number, number]> = [];
  for (let k = 0; k <= grid.cols; k++) lines.push([k * colW, 0, k * colW, grid.height]);
  for (let j = 0; j <= rows; j++) lines.push([0, j * grid.rowH, grid.width, j * grid.rowH]);
  return (
    <motion.svg
      aria-hidden
      className="pointer-events-none absolute left-0 top-0 overflow-visible"
      width={grid.width}
      height={grid.height}
      initial={{ opacity: allowed ? 1 : 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, transition: { duration: 0.15 } }}
    >
      {lines.map(([x1, y1, x2, y2], i) => (
        <motion.line
          key={i}
          x1={x1}
          y1={y1}
          x2={x2}
          y2={y2}
          stroke="var(--accent)"
          strokeWidth={1}
          strokeOpacity={0.7}
          initial={allowed ? { pathLength: 0 } : false}
          animate={{ pathLength: 1 }}
          transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1], delay: Math.min(i, 12) * 0.01 }}
        />
      ))}
    </motion.svg>
  );
}
