import type { ComponentPropsWithoutRef, ReactNode } from "react";
import { cx } from "@/lib/cx";
import { Surface, type SurfaceRadius, type SurfaceTag } from "@/components/ds/surface";

/**
 * A card: paper (level 2) that can be picked up. `interactive` makes it rise 2 px and cast its
 * level-3 shadow on hover (pointer devices only, a colour step with reduced motion), and
 * `actions` is the context-action slot: shown on hover and on keyboard focus inside the card,
 * always visible on touch. Put real controls there (an Open link, a Study next button), never
 * decoration; they must work without the hover (the card's own link or button does the same job).
 */
export function Card({
  as,
  interactive = false,
  actions,
  radius = "card",
  className,
  children,
  ...rest
}: {
  as?: SurfaceTag;
  interactive?: boolean;
  actions?: ReactNode;
  radius?: SurfaceRadius;
} & ComponentPropsWithoutRef<"div">) {
  return (
    <Surface as={as} level={2} radius={radius} className={cx("relative", interactive && "card-lift", className)} {...rest}>
      {children}
      {actions && <div className="card-actions absolute right-3 top-3 z-10 flex items-center gap-1">{actions}</div>}
    </Surface>
  );
}
