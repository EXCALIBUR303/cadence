"use client";

import { format } from "date-fns";
import Link from "next/link";
import { BookStack } from "@/components/art/book-stack";
import { RollingNumber } from "@/components/motion/rolling-number";
import { ArrowIcon } from "@/components/shell/icons";
import { subjectHref } from "@/lib/routes";
import { formatClock } from "@/lib/schedule/format";
import type { NextClass } from "@/lib/today/tiles";
import { Tile, TileEmpty } from "./tile";

/** The countdown chip: minutes under two hours, otherwise the clock time. */
function Chip({ next }: { next: NextClass }) {
  if (next.state === "now") return <span className="rounded-pill bg-accent-soft px-2.5 py-0.5 text-xs font-medium" data-next-chip>In class now</span>;
  if (next.state === "soon" && (next.minutes ?? 0) <= 120) {
    return (
      <span className="tabular rounded-pill bg-accent-soft px-2.5 py-0.5 text-xs font-medium" data-next-chip>
        In <RollingNumber value={next.minutes ?? 0} /> min
      </span>
    );
  }
  if (next.state === "first") return <span className="rounded-pill border border-border px-2.5 py-0.5 text-xs text-text-muted" data-next-chip>First class</span>;
  return <span className="tabular rounded-pill border border-border px-2.5 py-0.5 text-xs text-text-muted" data-next-chip>{next.state === "later" ? format(next.start, "EEE") + " " : ""}{formatClock(next.start)}</span>;
}

/**
 * Next class: the subject, a countdown chip, the time range and the room, with the stack of books
 * engraved at the bottom right. An arrow opens the subject. On another day it is that day's first.
 */
export function NextClassTile({ next, hasTimetable, viewing, span }: { next?: NextClass; hasTimetable: boolean; viewing: boolean; span?: string }) {
  const title = viewing ? "First class" : "Next class";
  if (!next) {
    return (
      <Tile title={title} testId="next-class" span={span}>
        {hasTimetable ? <TileEmpty>{viewing ? "No classes on this day." : "No more classes this week."}</TileEmpty> : <TileEmpty action={{ label: "Build your week →", href: "/schedule" }}>Add your timetable and your next class shows here.</TileEmpty>}
      </Tile>
    );
  }
  return (
    <Tile title={title} testId="next-class" span={span} className="relative overflow-hidden">
      <div className="relative z-10 flex min-w-0 flex-col items-start gap-2">
        <Chip next={next} />
        <p className="truncate font-display text-2xl leading-tight" style={{ color: next.color }} data-next-title>{next.title}</p>
        <p className="tabular text-sm text-text-muted">
          {next.end ? `${formatClock(next.start)} – ${formatClock(next.end)}` : `${format(next.start, "EEE")} ${formatClock(next.start)}`}
          {next.room ? ` · ${next.room}` : ""}
        </p>
        <Link href={subjectHref(next.subjectId)} aria-label={`Open ${next.title}`} className="hit relative mt-1 grid size-9 place-items-center rounded-pill border border-border-strong text-text-muted transition-colors hover:bg-surface-2 hover:text-text">
          <ArrowIcon />
        </Link>
      </div>
      <BookStack aria-hidden className="pointer-events-none absolute -bottom-2 -right-2 h-24 w-auto text-stone opacity-60" />
    </Tile>
  );
}
