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
        className="group -mx-3 flex items-center justify-between gap-4 rounded-card px-3 py-2 text-sm transition-colors hover:bg-surface-2"
      >
        <span className="min-w-0 truncate text-text-muted">
          Continue · <span className="text-text">{resume.subjectName} — {resume.title}</span>
          {resume.pageCount > 0 && <span className="tabular"> · p.{resume.page}</span>}
        </span>
        <span className="inline-flex shrink-0 items-center gap-1.5 rounded-pill border border-border-strong px-3 py-1 text-xs transition-colors group-hover:bg-surface-1">
          Resume <ArrowIcon width={13} height={13} />
        </span>
      </Link>
    );
  }
  if (!hasSubjects) return null;
  return (
    <Link
      href="/subjects"
      className="-mx-3 flex items-center justify-between gap-4 rounded-card px-3 py-2 text-sm text-text-muted transition-colors hover:bg-surface-2 hover:text-text pointer-coarse:min-h-11"
    >
      <span>Nothing to resume yet. Open a subject and add your first PDF.</span>
      <ArrowIcon width={14} height={14} className="shrink-0" />
    </Link>
  );
}
