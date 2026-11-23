import type { ComponentPropsWithoutRef, ElementType } from "react";
import { cx } from "@/lib/cx";

/**
 * Surface levels (docs/v3/ARCHITECTURE.md §1.2). A higher level is lighter or whiter and casts a
 * longer, softer shadow:
 *   0 well      sunken: chart plots, tab tracks, trays
 *   2 paper     cards, the ledger, the overview band
 *   3 lifted    hovered or dragged cards, the sticky header
 *   4 floating  popovers, menus, dialogs (`top` is the whiter sheet in light, a plain level 4 in dark)
 * Level 1 is the desk itself (`--bg`), which needs no component.
 */
export type SurfaceLevel = 0 | 2 | 3 | 4;
export type SurfaceRadius = "chip" | "card" | "panel" | "pill" | "none";

const RADIUS: Record<SurfaceRadius, string> = {
  chip: "rounded-chip",
  card: "rounded-card",
  panel: "rounded-panel",
  pill: "rounded-pill",
  none: "",
};

/** The block elements a surface may be (all take the same props as a div). */
export type SurfaceTag = "div" | "section" | "article" | "aside" | "li" | "ul" | "header" | "footer" | "nav" | "form";

type Props = {
  as?: SurfaceTag;
  level?: SurfaceLevel;
  radius?: SurfaceRadius;
  /** Level 4 only: the top sheet (whiter than paper in the light theme). */
  top?: boolean;
  /** A hairline border (default on for levels 2-4). */
  bordered?: boolean;
} & ComponentPropsWithoutRef<"div">;

export function Surface({ as, level = 2, radius = "card", top, bordered, className, ...rest }: Props) {
  const Tag = (as ?? "div") as ElementType;
  const border = bordered ?? level !== 0;
  return (
    <Tag
      data-surface={level}
      data-top={level === 4 && top ? "" : undefined}
      className={cx(`surface-l${level}`, RADIUS[radius], border && "border border-border", className)}
      {...rest}
    />
  );
}
