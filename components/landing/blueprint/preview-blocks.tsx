"use client";

import { format } from "date-fns";
import { ProgressRule } from "@/components/ds/progress-rule";
import { ExamCountdown } from "@/components/today/exam-countdown";
import { Instrument } from "@/components/today/instrument";
import { TimelineStrip } from "@/components/today/timeline-strip";
import { demoExams, demoToday } from "@/lib/welcome/demo";
import type { Block } from "./sheet-config";

const noop = () => {};

/**
 * What goes inside each drawn block once the drawing turns into a preview: the real dial and the
 * real ribbon (in their non-interactive preview mode, the same one onboarding's hand-off uses),
 * plus the header, the exam card and the register rows built from the labelled sample semester in
 * `lib/welcome/demo.ts`. Nothing here is the visitor's own data, and the sheet says so ("SAMPLE
 * DATA" in the title block). `compact` is the phone's one-line rows.
 */
export function PreviewBlock({ block, now, compact }: { block: Block; now: number; compact: boolean }) {
  if (!now) return null; // the sample is dated from the visitor's clock, which prerendering does not have
  const demo = demoToday(now);
  switch (block.kind) {
    case "header":
      return (
        <div className="flex size-full items-center justify-between gap-3 px-4 text-xs">
          <span className="flex items-center gap-2 rounded-pill border border-border-strong bg-surface-2 py-1.5 pl-2.5 pr-3 text-text">
            <span className="size-2 rounded-pill" style={{ background: "var(--subject-3)" }} aria-hidden />
            {demo.classes[0].title}
            <span className="tabular text-text-muted">· 14 min</span>
          </span>
          {!compact && (
            <span className="flex items-center gap-2 text-text-muted">
              <span className="rounded-pill border border-border px-3 py-1.5">Search or jump</span>
              <span className="grid size-7 place-items-center rounded-pill border border-border" aria-hidden>
                ◐
              </span>
            </span>
          )}
        </div>
      );
    case "dial":
      return (
        <Instrument
          className="size-full"
          now={now}
          classes={demo.classes}
          pins={demo.pins}
          exam={demo.exam}
          hasTimetable
          interactive={false}
          onSkip={noop}
          onRestore={noop}
        />
      );
    case "exam": {
      const e = demoExams(now)[0];
      return (
        <div className={`flex size-full flex-col justify-between ${compact ? "p-3" : "p-5"}`}>
          <div>
            <p className="type-label">Next exam</p>
            <p className={`${compact ? "text-sm" : "text-base"} mt-1 font-medium`}>{e.title}</p>
          </div>
          <ExamCountdown at={e.at} now={now} size={compact ? "sm" : "md"} />
          <div className="flex flex-col gap-1.5">
            <ProgressRule value={e.revised / e.units} ticks={e.units} tint={e.subject.color} label={`${e.subject.name} revised (sample)`} />
            <p className="tabular text-xs text-text-muted">
              {e.revised} of {e.units} units revised
            </p>
          </div>
        </div>
      );
    }
    case "ribbon":
      return (
        <div className="size-full overflow-hidden px-3 py-2">
          <TimelineStrip now={now} classes={demo.classes} pins={demo.pins} hasTimetable interactive={false} />
        </div>
      );
    case "row": {
      const i = Number(block.id.split("-")[1] ?? 0);
      const c = demo.classes[i % demo.classes.length];
      return (
        <div className={`flex size-full items-center gap-3 ${compact ? "px-3 text-xs" : "px-4 text-sm"}`}>
          <span className="size-2.5 shrink-0 rounded-pill" style={{ background: c.color }} aria-hidden />
          <span className="min-w-0 flex-1 truncate font-medium">{c.title}</span>
          <span className="tabular shrink-0 text-text-muted">{format(c.start, "HH:mm")}</span>
        </div>
      );
    }
  }
}
