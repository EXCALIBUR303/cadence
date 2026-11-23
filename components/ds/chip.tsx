import type { ReactNode } from "react";
import { cx } from "@/lib/cx";

/** A small pill: a label with an optional pigment dot (a subject, a kind). `selected` is a colour step plus `aria-pressed` when it is a button. */
export function Chip({
  children,
  dot,
  selected = false,
  as: As = "span",
  className,
  ...rest
}: {
  children: ReactNode;
  /** CSS colour for the leading dot */
  dot?: string;
  selected?: boolean;
  as?: "span" | "button";
  className?: string;
} & React.ComponentPropsWithoutRef<"button">) {
  return (
    <As
      {...(As === "button" ? { type: "button" as const, "aria-pressed": selected } : {})}
      className={cx(
        "inline-flex items-center gap-1.5 rounded-pill border px-2.5 py-1 text-xs",
        selected ? "border-transparent bg-accent-soft text-text" : "border-border bg-surface-1 text-text-muted",
        As === "button" && "transition-colors hover:bg-surface-2 hover:text-text pointer-coarse:min-h-11",
        className,
      )}
      {...rest}
    >
      {dot && <span aria-hidden className="size-2 rounded-pill" style={{ background: dot }} />}
      {children}
    </As>
  );
}
