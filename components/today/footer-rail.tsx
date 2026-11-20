"use client";

import type { TodayExtras } from "@/lib/today/extras";
import { StorageBadge } from "@/components/shell/storage-badge";
import { ContinueStrip } from "./continue-strip";

/**
 * The foot of the page, ruled off like a colophon: where you left off on the left,
 * where your data lives on the right. In onboarding's hand-off (`flight`) the storage
 * half is left out: nothing is stored yet, and the badge would pop in late.
 */
export function FooterRail({ resume, hasSubjects, flight = false }: { resume: TodayExtras["resume"]; hasSubjects: boolean; flight?: boolean }) {
  return (
    <footer className="flex flex-col gap-3 border-t border-border-strong pt-4 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
      <div className="min-w-0 flex-1">
        <ContinueStrip resume={resume} hasSubjects={hasSubjects} />
      </div>
      {!flight && (
        <div className="shrink-0">
          <StorageBadge />
        </div>
      )}
    </footer>
  );
}
