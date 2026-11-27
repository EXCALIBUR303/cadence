import Link from "next/link";
import type { ReactNode } from "react";
import { Card } from "@/components/ds/card";
import { cx } from "@/lib/cx";

/**
 * The frame every Today tile shares (docs/v3 §6.2): a level-2 card with a `.type-label` title and
 * one real action. `href` makes the whole tile a link (the title is then the link's name); without
 * it the tile holds its own controls and `action` is the one link in the corner.
 */
export function Tile({
  title,
  children,
  href,
  action,
  className,
  testId,
  span,
}: {
  title: string;
  children: ReactNode;
  /** the whole tile opens this */
  href?: string;
  /** a small link in the corner, for tiles that hold their own controls */
  action?: { label: string; href: string };
  className?: string;
  testId: string;
  /** desktop column span in the 12-column row */
  span?: string;
}) {
  return (
    <Card as="section" interactive={!!href} aria-label={title} data-tile={testId} className={cx("@container flex min-w-0 flex-col gap-3 p-4 sm:p-5", span, className)}>
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="type-label">{title}</h2>
        {action && (
          <Link href={action.href} className="relative z-10 shrink-0 text-xs text-text-faint transition-colors hover:text-text pointer-coarse:inline-flex pointer-coarse:min-h-11 pointer-coarse:items-center">
            {action.label}
          </Link>
        )}
      </div>
      {children}
      {href && <Link href={href} aria-label={`${title}: open`} className="absolute inset-0 z-0 rounded-card" />}
    </Card>
  );
}

/** What a tile says when there is nothing to show yet: a sentence and, if there is one, the way to fill it. */
export function TileEmpty({ children, action }: { children: ReactNode; action?: { label: string; href: string } }) {
  return (
    <div className="flex flex-1 flex-col items-start justify-center gap-2 text-sm text-text-muted">
      <p>{children}</p>
      {action && (
        <Link href={action.href} className="relative z-10 text-xs text-accent underline-offset-4 hover:underline pointer-coarse:inline-flex pointer-coarse:min-h-11 pointer-coarse:items-center">
          {action.label}
        </Link>
      )}
    </div>
  );
}
