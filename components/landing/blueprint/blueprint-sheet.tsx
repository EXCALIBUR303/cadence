"use client";

import { AnimatePresence, motion } from "motion/react";
import { DrawSVGPlugin } from "gsap/DrawSVGPlugin";
import { SplitText } from "gsap/SplitText";
import { useId, useState } from "react";
import { CompassRose } from "@/components/art/compass-rose";
import { DraftingGrid } from "@/components/art/drafting-grid";
import { useNow } from "@/lib/clock";
import { gsapEase, springs } from "@/lib/motion";
import { useLanding } from "../shared/landing-context";
import type { TimelineBuild } from "../shared/use-landing-timeline";
import { registerGsapPlugins } from "../shared/use-landing-timeline";
import { useStageScale } from "../shared/use-stage-scale";
import { PreviewBlock } from "./preview-blocks";
import type { Block, SheetConfig } from "./sheet-config";

registerGsapPlugins(DrawSVGPlugin, SplitText);

/** Where a block's pin sits: a corner of its outline, clear of the sheet's edge (the header's goes at its centre, where it has no controls). */
function pinAt(b: Block): { left: number; top: number } {
  if (b.round === "circle") return { left: b.x + b.w * 0.86, top: b.y + b.h * 0.14 };
  if (b.kind === "header") return { left: b.x + b.w / 2, top: b.y + b.h / 2 };
  return { left: b.x + b.w - 12, top: b.y + 12 };
}

const outlineProps = (b: Block) =>
  b.round === "circle"
    ? ({ as: "circle", cx: b.x + b.w / 2, cy: b.y + b.h / 2, r: b.w / 2 } as const)
    : ({ as: "rect", x: b.x, y: b.y, width: b.w, height: b.h, rx: b.round } as const);

function Outline({ b, className }: { b: Block; className: string }) {
  const o = outlineProps(b);
  return o.as === "circle" ? (
    <circle data-outline data-bp-hide className={className} cx={o.cx} cy={o.cy} r={o.r} />
  ) : (
    <rect data-outline data-bp-hide className={className} x={o.x} y={o.y} width={o.width} height={o.height} rx={o.rx} />
  );
}

/**
 * Adds the sheet's own part of the intro to the landing's master timeline (docs/v3/ARCHITECTURE.md
 * §5.3), in seconds from the first paint:
 *
 *   0 – 0.9   the major grid draws, left to right, then top to bottom; the minor grid fades in
 *   0.6 – 1.9 the outlines of the dashboard trace in
 *   0.9 – 2.1 the dimension lines draw and their numbers are typed
 *   1.9 – 3.0 hatch fills, then each block lifts off the sheet (up 4 px, its shadow fading in)
 *   3.0 – 4.2 each outline crossfades into its live preview (the preview opens from the outline's
 *             box); the header settles last
 *   4.2       the annotation pins and legend appear (the caller adds Enter)
 *
 * Every tween is `fromTo`, so the end state never depends on what the stylesheet says before the
 * script runs. Returns the time the sheet has finished.
 */
export function sheetIn({ tl, gsap, phone, root }: Pick<TimelineBuild, "tl" | "gsap" | "phone" | "root">, at = 0): number {
  // grid
  // The grid lines (`x` = the vertical ones, `y` = the horizontal ones) are straight, so they "draw" by scaling along their own axis
  // (a transform) instead of DrawSVG's per-frame dash writes: there are over a hundred of them,
  // and MotionScore graded that frame thrashing (F). The look is the same: a line extending.
  // `svgOrigin` is each line's own start point, read from its attributes: GSAP then never measures
  // the element (getBBox on every line is what made the first version thrash too).
  const start = (_i: number, el: Element) => `${el.getAttribute("x1")} ${el.getAttribute("y1")}`;
  tl.fromTo('[data-major="x"]', { scaleY: 0, svgOrigin: start }, { scaleY: 1, svgOrigin: start, duration: 0.45, stagger: 0.015, ease: "none" }, at);
  tl.fromTo('[data-major="y"]', { scaleX: 0, svgOrigin: start }, { scaleX: 1, svgOrigin: start, duration: 0.45, stagger: 0.015, ease: "none" }, at + 0.3);
  tl.fromTo("[data-minor]", { opacity: 0 }, { opacity: 0.6, duration: 0.6, ease: "none" }, at + 0.3);
  // outlines
  tl.fromTo("[data-outline]", { drawSVG: "0%", opacity: 1 }, { drawSVG: "100%", duration: 0.7, stagger: 0.08, ease: gsapEase.inOut }, at + 0.6);
  // dimensions: the line, then the number typed
  tl.fromTo("[data-dim]", { drawSVG: "0%", opacity: 1 }, { drawSVG: "100%", duration: 0.5, stagger: 0.1, ease: gsapEase.inOut }, at + 0.9);
  // the numbers are typed: SplitText cuts each into characters that appear one by one
  const labels = gsap.utils.toArray<HTMLElement>("[data-dim-label]", root);
  const split = SplitText.create(labels, { type: "chars", aria: "none" });
  tl.fromTo(labels, { opacity: 1 }, { opacity: 1, duration: 0 }, at + 1.2);
  tl.fromTo(split.chars, { opacity: 0 }, { opacity: 1, duration: 0.05, stagger: 0.07, ease: "none" }, at + 1.2);
  if (!phone) {
    tl.fromTo("[data-title-block]", { opacity: 0 }, { opacity: 1, duration: 0.5, ease: "none" }, at + 1.4);
    tl.fromTo("[data-compass] [data-draw]", { strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: 0.9, stagger: 0.08, ease: gsapEase.out }, at + 1.2);
  }
  // hatch, then the blocks lift off the sheet in reading order
  tl.fromTo("[data-hatch]", { opacity: 0 }, { opacity: 1, duration: 0.4, stagger: 0.05, ease: "none" }, at + 1.9);
  tl.fromTo("[data-plate]", { opacity: 0, y: 0 }, { opacity: 1, y: -4, duration: 0.5, stagger: 0.08, ease: gsapEase.out }, at + 2.2);
  // outline -> live preview
  // (immediateRender off: the earlier tweens on these elements own their starting state)
  tl.fromTo("[data-outline]", { opacity: 1 }, { opacity: 0, duration: 0.5, stagger: 0.06, ease: "none", immediateRender: false }, at + 3.0);
  tl.fromTo("[data-hatch]", { opacity: 1 }, { opacity: 0, duration: 0.4, stagger: 0.06, ease: "none", immediateRender: false }, at + 3.0);
  tl.fromTo(
    "[data-block]:not([data-block-id='header'])",
    { clipPath: "inset(0 100% 0 0)", opacity: 1, y: 0 },
    { clipPath: "inset(0 0% 0 0)", y: -4, duration: 0.6, stagger: 0.09, ease: gsapEase.out },
    at + 3.0,
  );
  tl.fromTo("[data-block-id='header']", { clipPath: "inset(0 100% 0 0)", opacity: 1 }, { clipPath: "inset(0 0% 0 0)", duration: 0.5, ease: gsapEase.out }, at + 3.7);
  // pins and legend
  tl.fromTo("[data-pin], [data-legend]", { opacity: 0 }, { opacity: 1, duration: 0.4, stagger: 0.05, ease: "none" }, at + 4.2);
  return at + 4.6;
}

/**
 * The Blueprint's sheet: drafting paper with a grid, ink outlines of the dashboard's own layout,
 * dimension lines, a title block and a compass rose, which a GSAP timeline (`sheetIn`) turns into
 * a live preview of Today built from real components and labelled sample data. Hovering a block
 * once the intro is over shows its annotation again; with reduced motion the annotations are
 * pinned and listed. The whole stage is one image to assistive technology.
 */
export function BlueprintSheet({ config }: { config: SheetConfig }) {
  const now = useNow();
  const { reduced, done } = useLanding();
  const { ref, scale } = useStageScale(config.w);
  const hatchId = useId();
  const [hover, setHover] = useState<string | null>(null);
  const phone = config.id === "phone";
  const noted = config.blocks.filter((b) => b.note);

  return (
    <div className="flex flex-col gap-4">
      <div ref={ref} className="relative w-full overflow-hidden" style={{ height: config.h * scale }}>
        <div
          data-stage
          role="img"
          aria-label="A preview of the Today screen, drawn as a blueprint and filled in with sample data"
          className="absolute left-0 top-0 rounded-[6px] border border-border-strong bg-surface-1 text-stone"
          style={{ width: config.w, height: config.h, transform: `scale(${scale})`, transformOrigin: "top left" }}
        >
          {/* the paper's grid */}
          <div className="absolute inset-0">
            <DraftingGrid width={config.w} height={config.h} minor={config.minor} major={config.major} />
          </div>

          {/* plates: what each block lifts off the sheet on */}
          {config.blocks.map((b) => (
            <div
              key={`plate-${b.id}`}
              data-plate
              data-engine="gsap"
              data-bp-hide
              className="surface-l2 absolute border border-border"
              style={{ left: b.x, top: b.y, width: b.w, height: b.h, borderRadius: b.round === "circle" ? 9999 : b.round }}
            />
          ))}

          {/* the live blocks */}
          {config.blocks.map((b) => (
            <div
              key={b.id}
              data-block
              data-block-id={b.id}
              data-engine="gsap"
              data-bp-hide
              onPointerEnter={() => setHover(b.id)}
              onPointerLeave={() => setHover((h) => (h === b.id ? null : h))}
              className="absolute overflow-hidden text-text"
              style={{ left: b.x, top: b.y, width: b.w, height: b.h, borderRadius: b.round === "circle" ? 9999 : b.round }}
            >
              <PreviewBlock block={b} now={now} compact={phone} />
            </div>
          ))}

          {/* ink: hatch fills, outlines and dimension lines */}
          <svg viewBox={`0 0 ${config.w} ${config.h}`} width={config.w} height={config.h} className="pointer-events-none absolute inset-0" fill="none" aria-hidden focusable="false">
            <defs>
              <pattern id={hatchId} width={6} height={6} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                <path d="M0 0V6" stroke="var(--stone-faint)" strokeWidth={1} />
              </pattern>
            </defs>
            {config.blocks.map((b) =>
              b.round === "circle" ? (
                <circle key={`h-${b.id}`} data-hatch data-bp-hide cx={b.x + b.w / 2} cy={b.y + b.h / 2} r={b.w / 2} fill={`url(#${hatchId})`} />
              ) : (
                <rect key={`h-${b.id}`} data-hatch data-bp-hide x={b.x} y={b.y} width={b.w} height={b.h} rx={b.round} fill={`url(#${hatchId})`} />
              ),
            )}
            <g stroke="currentColor" strokeWidth={1.25}>
              {config.blocks.map((b) => (
                <Outline key={`o-${b.id}`} b={b} className="" />
              ))}
            </g>
            <g stroke="currentColor" strokeWidth={1}>
              {config.dims.map((d) => (
                <path key={d.id} data-dim data-bp-hide d={`M${d.x1} ${d.y1}H${d.x2}M${d.x1} ${d.y1 - 5}v10M${d.x2} ${d.y2 - 5}v10`} />
              ))}
            </g>
          </svg>

          {/* numbers on the dimension lines, typed in */}
          {config.dims.map((d) => (
            <span
              key={`l-${d.id}`}
              data-dim-label
              data-bp-hide
              className="tabular absolute -translate-x-1/2 -translate-y-full bg-surface-1 px-1.5 text-[11px] tracking-[0.08em] text-stone"
              style={{ left: (d.x1 + d.x2) / 2, top: d.y1 - 3 }}
            >
              {d.label}
            </span>
          ))}

          {/* title block and compass rose (desktop sheet only) */}
          {config.titleBlock && (
            <div
              data-title-block
              data-bp-hide
              className="tabular absolute flex flex-col justify-between border border-stone p-3 text-[10px] uppercase leading-4 tracking-[0.14em] text-stone"
              style={{ left: config.titleBlock.x, top: config.titleBlock.y, width: config.titleBlock.w, height: config.titleBlock.h }}
            >
              <span className="text-[11px]">Cadence · Sheet 1 of 1 · Scale 1:1</span>
              <span>Drawn for: your semester</span>
              <span>Sample data. Nothing here is yours yet</span>
            </div>
          )}
          {config.compass && (
            <div data-compass data-bp-hide className="absolute text-stone" style={{ left: config.compass.x, top: config.compass.y, width: config.compass.size, height: config.compass.size }}>
              <CompassRose draw className="size-full" />
            </div>
          )}

          {/* annotation pins */}
          {noted.map((b, i) => (
            <span
              key={`pin-${b.id}`}
              data-pin
              data-bp-hide
              className="tabular absolute grid size-5 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-pill border border-stone bg-surface-1 text-[10px] text-stone"
              style={pinAt(b)}
              aria-hidden
            >
              {i + 1}
            </span>
          ))}

          {/* hover callout: the blueprint annotation comes back */}
          <AnimatePresence>
            {!reduced && done && hover && (
              <motion.div
                key={hover}
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                transition={springs.snappy}
                className="surface-l3 pointer-events-none absolute z-10 max-w-[260px] rounded-card border border-border-strong px-3 py-2 text-xs text-text"
                style={{
                  left: Math.min(config.blocks.find((b) => b.id === hover)!.x + 12, config.w - 272),
                  top: config.blocks.find((b) => b.id === hover)!.y + config.blocks.find((b) => b.id === hover)!.h - 8,
                  transform: "translateY(-100%)",
                }}
              >
                {(() => {
                  const n = config.blocks.find((b) => b.id === hover)?.note;
                  return n ? (
                    <>
                      <span className="font-medium">{n.title}</span>
                      <span className="mt-0.5 block text-text-muted">{n.body}</span>
                    </>
                  ) : null;
                })()}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>

      {/* the annotations as real text, in the same order as the pins */}
      <ol data-legend data-bp-hide data-engine="gsap" className="grid gap-x-8 gap-y-1.5 text-sm text-text-muted sm:grid-cols-2 lg:grid-cols-3" aria-label="What each part of the drawing is">
        {noted.map((b, i) => (
          <li key={b.id} className="flex gap-2">
            <span className="tabular grid size-5 shrink-0 place-items-center rounded-pill border border-stone text-[10px] text-stone" aria-hidden>
              {i + 1}
            </span>
            <span>
              <span className="font-medium text-text">{b.note?.title}.</span> {b.note?.body}
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}
