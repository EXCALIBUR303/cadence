"use client";

import { ProgressRule } from "@/components/ds/progress-rule";
import { RollingNumber } from "@/components/motion/rolling-number";
import { progressHref } from "@/lib/routes";
import type { AcademicTile } from "@/lib/today/tiles";
import { Tile, TileEmpty } from "./tile";

/** Academic progress: units complete (every PDF in the unit revised), the percentage, and a rule cut into one tick per unit. */
export function AcademicTileCard({ tile, span }: { tile?: AcademicTile; span?: string }) {
  if (!tile) {
    return (
      <Tile title="Academic progress" testId="academic" span={span}>
        <TileEmpty action={{ label: "Open a subject", href: "/subjects" }}>Group a subject&apos;s PDFs into units and your progress shows here.</TileEmpty>
      </Tile>
    );
  }
  const pct = Math.round((tile.share ?? 0) * 100);
  return (
    <Tile title="Academic progress" href={progressHref("units")} testId="academic" span={span}>
      <div className="flex items-baseline justify-between gap-3">
        <p className="flex min-w-0 flex-wrap items-baseline gap-x-1.5 text-sm text-text-muted">
          <span>Completed units</span>
          <span className="tabular flex items-baseline gap-1 whitespace-nowrap text-lg font-medium text-text" data-units-line><RollingNumber value={tile.completed} /> <span>/ {tile.total}</span></span>
        </p>
        <span className="tabular shrink-0 font-display text-2xl" data-units-pct>{pct}%</span>
      </div>
      <ProgressRule value={tile.share ?? 0} ticks={tile.total} label="Units completed" thick />
      <p className="text-xs text-text-faint">A unit is complete when every PDF in it is revised.</p>
    </Tile>
  );
}
