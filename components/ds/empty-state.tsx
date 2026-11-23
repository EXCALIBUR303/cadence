import type { ReactNode } from "react";
import { cx } from "@/lib/cx";

/**
 * Calm and useful: an engraving (components/art/*, optional), what this place will hold, and at
 * most one real action. No exclamation marks, no "Oops".
 */
export function EmptyState({
  art,
  title,
  children,
  action,
  className,
}: {
  art?: ReactNode;
  title: string;
  /** one or two sentences: what will appear here, and how */
  children?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cx("flex flex-col items-center gap-3 rounded-card border border-dashed border-border-strong px-6 py-10 text-center", className)}>
      {art && (
        <div aria-hidden className="text-stone">
          {art}
        </div>
      )}
      <p className="type-section">{title}</p>
      {children && <p className="max-w-prose text-sm text-text-muted">{children}</p>}
      {action}
    </div>
  );
}
