"use client";

import { motion } from "motion/react";
import Link from "next/link";
import type { ComponentPropsWithoutRef, ReactNode } from "react";
import { cx } from "@/lib/cx";
import { interaction, springs } from "@/lib/motion";
import { useTransition } from "@/lib/use-transition";

export type ButtonVariant = "primary" | "quiet" | "ghost" | "danger";
export type ButtonSize = "sm" | "md" | "lg";

/** One row per variant. Disabled is a colour (never opacity): faint text on the well. */
const VARIANT: Record<ButtonVariant, string> = {
  primary:
    "bg-accent text-accent-fg hover:bg-[color-mix(in_oklab,var(--accent),var(--text)_12%)] disabled:bg-surface-2 disabled:text-text-faint",
  quiet: "border border-border-strong bg-surface-2 text-text hover:bg-surface-3 disabled:bg-surface-0 disabled:text-text-faint",
  ghost: "text-text-muted hover:bg-surface-2 hover:text-text disabled:text-text-faint disabled:hover:bg-transparent",
  danger: "border border-border-strong text-danger hover:bg-surface-2 disabled:text-text-faint",
};
/** 32 compact (pointer only), 40 default, 48 primary. Every size is at least 44 px on touch. */
const SIZE: Record<ButtonSize, string> = {
  sm: "h-8 px-3 text-[13px] pointer-coarse:min-h-11",
  md: "h-10 px-4 text-sm pointer-coarse:min-h-11",
  lg: "h-12 px-6 text-base",
};
const BASE =
  "relative inline-flex select-none items-center justify-center gap-2 whitespace-nowrap rounded-pill font-medium transition-colors disabled:cursor-not-allowed";

/**
 * The button's classes as a string, for the places that must stay a plain element (a label wrapping
 * a file input, a Radix trigger that clones its child). Same look as `Button`; press feedback is
 * the CSS `:active` scale instead of a spring.
 */
export function buttonClass({ variant = "quiet", size = "md", className }: { variant?: ButtonVariant; size?: ButtonSize; className?: string } = {}) {
  return cx(BASE, VARIANT[variant], SIZE[size], "active:scale-[0.98]", className);
}

type Common = { variant?: ButtonVariant; size?: ButtonSize; loading?: boolean; icon?: ReactNode };

/**
 * The button. Press feedback is a 0.98 scale on `springs.press`; `loading` disables it, sets
 * `aria-busy` and shows the skeleton's sheen over it, so a pending action is visible without a
 * spinner. Use `ButtonLink` for navigation: same look, a real link.
 */
export function Button({
  variant = "quiet",
  size = "md",
  loading = false,
  icon,
  className,
  children,
  disabled,
  type = "button",
  ...rest
}: Common & Omit<ComponentPropsWithoutRef<"button">, "onDrag" | "onDragStart" | "onDragEnd" | "onAnimationStart">) {
  const press = useTransition(springs.press);
  return (
    <motion.button
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      whileTap={disabled || loading ? undefined : { scale: interaction.pressScale }}
      transition={press}
      className={cx(BASE, VARIANT[variant], SIZE[size], loading && "btn-loading", className)}
      {...rest}
    >
      {icon}
      {children}
    </motion.button>
  );
}

export function ButtonLink({
  variant = "quiet",
  size = "md",
  icon,
  className,
  children,
  ...rest
}: Omit<Common, "loading"> & ComponentPropsWithoutRef<typeof Link>) {
  return (
    <Link className={cx(BASE, VARIANT[variant], SIZE[size], "active:scale-[0.98]", className)} {...rest}>
      {icon}
      {children}
    </Link>
  );
}
