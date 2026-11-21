"use client";

import { useSubjectFocusProps, type FocusSource } from "@/lib/today/focus";

/**
 * A subject-tinted element that takes part in linked highlighting: it lights up when its
 * subject is focused elsewhere, dims when another subject is, and (with `source`) sets the
 * focus itself on hover / keyboard focus. Never put it on an element Motion animates the
 * opacity of: the dimming is a CSS opacity.
 */
export function Linked({
  subjectId,
  color,
  source,
  className = "",
  ring = true,
  children,
}: {
  subjectId?: string;
  /** CSS colour for the outline when linked (a subject token) */
  color?: string;
  source: FocusSource;
  className?: string;
  /** Outline the element when linked. Off for large containers, where it only adds noise. */
  ring?: boolean;
  children: React.ReactNode;
}) {
  const focus = useSubjectFocusProps(subjectId, source);
  return (
    <div
      data-subject={subjectId}
      data-ring={ring ? undefined : "none"}
      style={color ? ({ "--tint": color } as React.CSSProperties) : undefined}
      className={`transition-opacity duration-150 ${className}`}
      {...focus}
    >
      {children}
    </div>
  );
}
