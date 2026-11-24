"use client";

import { motion } from "motion/react";
import { progressHref } from "@/lib/routes";
import { tweens } from "@/lib/motion";
import type { TodayTiles } from "@/lib/today/tiles";
import { useMotionAllowed } from "@/lib/use-motion-allowed";
import { Tile, TileEmpty } from "./tile";

const minutesLabel = (m: number) => (m >= 60 ? `${Math.floor(m / 60)} h ${Math.round(m % 60)} min` : `${Math.round(m)} min`);

/**
 * This week: reading time for the last seven days as bars, today picked out in the accent and the
 * rest in the paper tone, with each completed focus block a dot above its bar. Plain markup (the
 * charts engine stays on the Progress page); the numbers are `weeklyActivity` and `focusBlocks`.
 */
export function WeekTile({ week, span }: { week: TodayTiles["week"]; span?: string }) {
  const allowed = useMotionAllowed();
  if (!week.any) {
    return (
      <Tile title="This week" testId="week" span={span}>
        <TileEmpty>Read a PDF in Study and your reading time appears here.</TileEmpty>
      </Tile>
    );
  }
  const top = Math.max(1, ...week.days.map((d) => d.minutes));
  const total = week.days.reduce((n, d) => n + d.minutes, 0);
  return (
    <Tile title="This week" href={progressHref("activity")} testId="week" span={span}>
      <p className="text-sm text-text-muted"><span className="tabular text-lg font-medium text-text" data-week-total>{minutesLabel(total)}</span> read</p>
      <ul className="grid h-28 grid-cols-7 items-end gap-2" aria-label="Minutes read, last seven days">
        {week.days.map((d, n) => (
          <li key={d.key} data-day={d.key} data-minutes={Math.round(d.minutes)} data-today={d.isToday ? "" : undefined} className="flex h-full min-w-0 flex-col items-center justify-end gap-1" title={`${d.key}: ${d.minutes ? minutesLabel(d.minutes) : "no reading"}${d.blocks ? `, ${d.blocks} focus ${d.blocks === 1 ? "block" : "blocks"}` : ""}`}>
            <span aria-hidden className="flex h-3 items-center gap-0.5">{Array.from({ length: Math.min(3, d.blocks) }, (_, k) => <span key={k} className="size-1.5 rounded-pill bg-text" />)}</span>
            <div className="flex w-full flex-1 items-end">
              <motion.span
                className="block w-full origin-bottom rounded-t-[3px]"
                style={{ height: `${Math.max(d.minutes > 0 ? 6 : 2, (d.minutes / top) * 100)}%`, background: d.minutes === 0 ? "var(--border-strong)" : d.isToday ? "var(--accent)" : "color-mix(in oklab, var(--accent) 38%, var(--surface-2))" }}
                initial={allowed ? { scaleY: 0 } : false}
                animate={{ scaleY: 1 }}
                transition={allowed ? { ...tweens.ink, delay: n * 0.04 } : { duration: 0 }}
              />
            </div>
            <span aria-hidden className={`font-mono text-[0.65rem] uppercase ${d.isToday ? "text-text" : "text-text-faint"}`}>{d.label}</span>
          </li>
        ))}
      </ul>
    </Tile>
  );
}
