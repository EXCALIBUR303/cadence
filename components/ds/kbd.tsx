import type { ReactNode } from "react";

/** A key cap, as in the shortcuts sheet. */
export function Kbd({ children }: { children: ReactNode }) {
  return <kbd className="tabular rounded-chip border border-border-strong bg-surface-2 px-1.5 py-0.5 text-xs text-text">{children}</kbd>;
}
