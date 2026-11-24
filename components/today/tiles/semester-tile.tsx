"use client";

import { motion } from "motion/react";
import { ratio } from "@/lib/analytics";
import { progressHref } from "@/lib/routes";
import { tweens } from "@/lib/motion";
import type { SemesterTile } from "@/lib/today/tiles";
import { useMotionAllowed } from "@/lib/use-motion-allowed";
import { Tile, TileEmpty } from "./tile";

const R_OUT = 52;
const R_IN = 38;
const circ = (r: number) => 2 * Math.PI * r;

/**
 * The Semester tile: time elapsed (outer arc, accent) and reading revised (inner arc, the
 * remainder hatched by the track); the centre says how far through the semester it is.
 * The whole tile opens Progress.
 */
export function SemesterTileCard({ tile, span }: { tile?: SemesterTile; span?: string }) {
  const allowed = useMotionAllowed();
  if (!tile) {
    return (
      <Tile title="Semester" testId="semester" span={span}>
        <TileEmpty action={{ label: "Set your semester dates", href: "/schedule" }}>No semester dates yet.</TileEmpty>
      </Tile>
    );
  }
  const { time, revision } = tile;
  const rev = ratio(revision);
  const ring = (r: number, v: number, color: string) => (
    <>
      <circle cx={60} cy={60} r={r} fill="none" stroke="var(--border-strong)" strokeWidth={7} opacity={0.5} />
      <motion.circle
        cx={60}
        cy={60}
        r={r}
        fill="none"
        stroke={color}
        strokeWidth={7}
        strokeLinecap="round"
        strokeDasharray={circ(r)}
        transform="rotate(-90 60 60)"
        initial={allowed ? { strokeDashoffset: circ(r) } : false}
        animate={{ strokeDashoffset: circ(r) * (1 - v) }}
        transition={allowed ? tweens.ink : { duration: 0 }}
      />
    </>
  );
  const pct = Math.round(time.elapsed * 100);
  const label =
    time.phase === "before" ? "Starts soon" : time.phase === "over" ? "Semester over" : `${time.weeks} weeks · ${Math.max(0, time.weeks - time.week)} remaining`;
  return (
    <Tile title="Semester" href={progressHref()} testId="semester" span={span}>
      <div className="flex flex-col items-start gap-3 @[17rem]:flex-row @[17rem]:items-center @[17rem]:gap-4">
        <figure className="relative size-28 shrink-0" aria-label={`Semester ${pct}% elapsed${rev === null ? "" : `, reading ${Math.round(rev * 100)}% revised`}`}>
          <svg viewBox="0 0 120 120" className="size-full" aria-hidden>
            {ring(R_OUT, time.elapsed, "var(--accent)")}
            {rev !== null && ring(R_IN, rev, "var(--subject-3)")}
          </svg>
          <span className="absolute inset-0 grid place-items-center text-center">
            <span className="flex flex-col items-center leading-none">
              <span className="font-display text-2xl" data-semester-pct>{pct}%</span>
              <span className="mt-1 font-mono text-[0.55rem] uppercase tracking-wider text-text-faint">Wk {time.week}/{time.weeks}</span>
            </span>
          </span>
        </figure>
        <div className="flex min-w-0 flex-col gap-1.5 text-sm">
        <dl className="flex min-w-0 flex-col gap-1.5">
          <div>
            <dt className="sr-only">Time left</dt>
            <dd><span className="tabular text-lg font-medium" data-days-left>{time.daysLeft}</span> <span className="text-text-muted">days left</span></dd>
          </div>
          <div>
            <dt className="sr-only">Reading revised</dt>
            <dd className="text-text-muted" data-revised-line>
              {rev === null ? "No PDFs yet" : <><span className="tabular text-text">{revision.revised}</span> of <span className="tabular text-text">{revision.total}</span> PDFs revised</>}
            </dd>
          </div>
        </dl>
          <p className="text-xs text-text-faint">{label}</p>
        </div>
      </div>
    </Tile>
  );
}
