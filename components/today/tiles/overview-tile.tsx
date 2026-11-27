"use client";

import { motion } from "motion/react";
import Link from "next/link";
import { subjectHref } from "@/lib/routes";
import { tweens } from "@/lib/motion";
import type { OverviewSlice } from "@/lib/today/tiles";
import { useMotionAllowed } from "@/lib/use-motion-allowed";
import { Tile, TileEmpty } from "./tile";

const R = 38;
const C = 2 * Math.PI * R;

/**
 * Subject overview: a donut of the PDFs revised, split by subject (the three with the most PDFs,
 * then "Others"), with a legend that carries each subject's own revised share, so colour is never
 * the only signal. A legend row opens that subject.
 */
export function OverviewTile({ slices, span }: { slices: OverviewSlice[]; span?: string }) {
  const allowed = useMotionAllowed();
  if (!slices.length) {
    return (
      <Tile title="Subject overview" testId="overview" span={span}>
        <TileEmpty>Mark a PDF revised and each subject&apos;s share appears here.</TileEmpty>
      </Tile>
    );
  }
  const total = slices.reduce((n, s) => n + s.revised, 0);
  // where each slice starts round the ring (running sum, computed up front)
  const starts = slices.map((_, n) => slices.slice(0, n).reduce((sum, s) => sum + (s.revised / total) * C, 0));
  return (
    <Tile title="Subject overview" testId="overview" span={span}>
      <div className="flex flex-col items-start gap-3 @[17rem]:flex-row @[17rem]:items-center @[17rem]:gap-4">
        <svg viewBox="0 0 100 100" className="size-24 shrink-0 -rotate-90" role="img" aria-label={`${total} PDFs revised, by subject: ${slices.map((s) => `${s.name} ${s.revised}`).join(", ")}`}>
          <circle cx={50} cy={50} r={R} fill="none" stroke="var(--border-strong)" strokeWidth={12} opacity={0.4} />
          {slices.map((s, n) => {
            const len = (s.revised / total) * C;
            const gap = slices.length > 1 ? 1.5 : 0;
            return (
              <motion.circle
                key={s.subjectId ?? "others"}
                cx={50}
                cy={50}
                r={R}
                fill="none"
                stroke={s.color}
                strokeWidth={12}
                strokeDasharray={`${Math.max(0, len - gap)} ${C}`}
                strokeDashoffset={-starts[n]}
                initial={allowed ? { opacity: 0 } : false}
                animate={{ opacity: 1 }}
                transition={allowed ? { ...tweens.ink, delay: n * 0.08 } : { duration: 0 }}
              />
            );
          })}
        </svg>
        <ul className="flex w-full min-w-0 flex-1 flex-col gap-1 text-sm" aria-label="Subjects">
          {slices.map((s) => {
            const body = (
              <>
                <span aria-hidden className="size-2.5 shrink-0 rounded-[3px]" style={{ background: s.color }} />
                <span className="min-w-0 flex-1 truncate">{s.name}</span>
                <span className="tabular text-xs text-text-muted">{s.share === null ? "–" : `${Math.round(s.share * 100)}%`}</span>
              </>
            );
            return (
              <li key={s.subjectId ?? "others"} data-slice={s.subjectId ?? "others"}>
                {s.subjectId ? (
                  <Link href={subjectHref(s.subjectId)} className="relative z-10 flex items-center gap-2 rounded-chip px-1 py-0.5 transition-colors hover:bg-surface-2 pointer-coarse:min-h-11">{body}</Link>
                ) : (
                  <span className="flex items-center gap-2 px-1 py-0.5">{body}</span>
                )}
              </li>
            );
          })}
        </ul>
      </div>
    </Tile>
  );
}
