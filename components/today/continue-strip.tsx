"use client";

import Link from "next/link";
import { ArrowIcon } from "@/components/shell/icons";
import { studyHref } from "@/lib/routes";
import type { TodayExtras } from "@/lib/today/extras";

/** Resume the last study session in one click; a gentle nudge to start when there's none. */
export function ContinueStrip({ resume, hasSubjects }: { resume: TodayExtras["resume"]; hasSubjects: boolean }) {
  if (resume) {
    return (
      <Link
        href={studyHref(resume.subjectId, resume.materialId)}
        className="group flex items-center justify-between gap-4 rounded-card border border-border bg-surface-1 px-4 py-3 text-sm transition-colors hover:bg-surface-2"
      >
        <span className="min-w-0 truncate text-text-muted">
          Continue · <span className="text-text">{resume.subjectName} — {resume.title}</span>
          {resume.pageCount > 0 && <span className="tabular"> · p.{resume.page}</span>}
        </span>
        <span className="inline-flex shrink-0 items-center gap-1.5 rounded-pill bg-surface-3 px-3 py-1 text-xs">
          Resume <ArrowIcon width={13} height={13} />
        </span>
      </Link>
    );
  }
  if (!hasSubjects) return null;
  return (
    <Link
      href="/subjects"
      className="flex items-center justify-between gap-4 rounded-card border border-dashed border-border-strong px-4 py-3 text-sm text-text-muted transition-colors hover:bg-surface-1 hover:text-text"
    >
      <span>Nothing to resume yet. Open a subject and add your first PDF.</span>
      <ArrowIcon width={14} height={14} className="shrink-0" />
    </Link>
  );
}
