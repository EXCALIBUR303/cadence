"use client";

import Link from "next/link";
import { Card } from "@/components/ds/card";
import { studyHref } from "@/lib/routes";
import { useShell } from "@/lib/shell";
import type { RecentMaterial } from "@/lib/today/tiles";

/**
 * Recent materials: up to three PDFs most recently opened, then Add material, which runs the
 * existing upload action (Quick add, Upload PDFs) unchanged. It is not the future import flow.
 * On a phone the row scrolls sideways inside itself, never the page.
 */
export function RecentMaterials({ items, hasSubjects, readOnly = false }: { items: RecentMaterial[]; hasSubjects: boolean; readOnly?: boolean }) {
  if (!items.length && (!hasSubjects || readOnly)) return null;
  return (
    <section aria-labelledby="recent-heading" data-tile="recent" className="flex flex-col gap-3">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="recent-heading" className="type-label">Recent materials</h2>
        <Link href="/subjects" className="relative text-xs text-text-faint transition-colors hover:text-text pointer-coarse:inline-flex pointer-coarse:min-h-11 pointer-coarse:items-center">View all →</Link>
      </div>
      <ul className="-mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-1 sm:mx-0 sm:grid sm:grid-cols-2 sm:overflow-visible sm:px-0 lg:grid-cols-4">
        {items.map((m) => (
          <li key={m.id} className="w-64 shrink-0 snap-start sm:w-auto">
            <Card as="div" interactive className="flex h-full flex-col gap-1.5 p-4" data-recent={m.id}>
              <Link href={studyHref(m.subjectId, m.id)} className="absolute inset-0 z-0 rounded-card" aria-label={`Study ${m.title}`} />
              <span className="flex items-center gap-1.5 text-xs text-text-muted">
                <span aria-hidden className="size-2 rounded-pill" style={{ background: m.color }} />
                <span className="truncate">{m.subject}{m.unit ? ` · ${m.unit}` : ""}</span>
              </span>
              <span className="line-clamp-2 text-sm font-medium">{m.title}</span>
              <span className="mt-auto text-xs text-text-faint">{m.revised ? "✓ Revised" : "Not yet revised"}</span>
            </Card>
          </li>
        ))}
        {hasSubjects && !readOnly && (
          <li className="w-56 shrink-0 snap-start sm:w-auto">
            <button
              type="button"
              onClick={() => useShell.getState().setQuickAdd("upload")}
              className="flex h-full min-h-24 w-full flex-col items-center justify-center gap-1 rounded-card border border-dashed border-border-strong p-4 text-sm text-text-muted transition-colors hover:bg-surface-2 hover:text-text"
            >
              <span aria-hidden className="text-xl leading-none">+</span>
              Add material
            </button>
          </li>
        )}
      </ul>
    </section>
  );
}
