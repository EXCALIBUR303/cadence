import { useId, type ReactNode } from "react";
import { cx } from "@/lib/cx";

/**
 * A labelled section: a mono label, a hairline rule, and one optional action at the right
 * ("View all →"). The label is the section's accessible name.
 */
export function Section({
  label,
  action,
  level = 2,
  className,
  children,
}: {
  label: string;
  action?: ReactNode;
  /** the heading level of the label (default h2) */
  level?: 2 | 3;
  className?: string;
  children: ReactNode;
}) {
  const id = useId();
  const H = level === 2 ? "h2" : "h3";
  return (
    <section aria-labelledby={id} className={cx("flex flex-col gap-4", className)}>
      <div className="flex items-center gap-3">
        <H id={id} className="type-label">
          {label}
        </H>
        <span aria-hidden className="h-px flex-1 bg-border" />
        {action}
      </div>
      {children}
    </section>
  );
}
