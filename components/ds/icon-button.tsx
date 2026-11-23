"use client";

import * as Tooltip from "@radix-ui/react-tooltip";
import { motion } from "motion/react";
import type { ComponentPropsWithoutRef, ReactNode } from "react";
import { cx } from "@/lib/cx";
import { interaction, springs } from "@/lib/motion";
import { useTransition } from "@/lib/use-transition";

/**
 * A square icon control. `label` is required: it is the accessible name and the tooltip. The
 * visible square is 36 px; on touch the hit area grows to 44 px. Wrap a group in a
 * Radix `Tooltip.Provider` (or rely on this one) so tooltips share their delay.
 */
export function IconButton({
  label,
  children,
  className,
  selected = false,
  type = "button",
  ...rest
}: {
  label: string;
  children: ReactNode;
  selected?: boolean;
  className?: string;
} & Omit<ComponentPropsWithoutRef<"button">, "aria-label" | "onDrag" | "onDragStart" | "onDragEnd" | "onAnimationStart">) {
  const press = useTransition(springs.press);
  return (
    <Tooltip.Provider delayDuration={400} skipDelayDuration={300}>
      <Tooltip.Root>
        <Tooltip.Trigger asChild>
          <motion.button
            type={type}
            aria-label={label}
            aria-pressed={rest["aria-pressed"] ?? (selected ? true : undefined)}
            whileTap={rest.disabled ? undefined : { scale: interaction.pressScale }}
            transition={press}
            className={cx(
              "relative grid size-9 place-items-center rounded-pill border border-border text-text-muted transition-colors hover:bg-surface-2 hover:text-text disabled:cursor-not-allowed disabled:text-text-faint pointer-coarse:size-11",
              selected && "bg-accent-soft text-text",
              className,
            )}
            {...rest}
          >
            {children}
          </motion.button>
        </Tooltip.Trigger>
        <Tooltip.Portal>
          <Tooltip.Content side="bottom" sideOffset={6} className="surface-tip z-50 rounded-chip border border-border-strong bg-surface-3 px-2.5 py-1.5 text-xs text-text shadow-elev-3">
            {label}
          </Tooltip.Content>
        </Tooltip.Portal>
      </Tooltip.Root>
    </Tooltip.Provider>
  );
}
