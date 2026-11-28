"use client";

import { RollingNumber } from "@/components/motion/rolling-number";
import type { Subject } from "@/lib/db/types";
import { untilParts } from "@/lib/schedule/format";
import type { ReminderTarget } from "@/lib/schedule/reminders";
import { URGENCY_COLOR, urgencyFor } from "@/lib/schedule/urgency";

/** CSS colour for a target: subject colour, tinted by urgency for exams/deadlines. */
export function targetColor(target: ReminderTarget, subjects: Record<string, Subject>, now: number): string {
  if (target.kind === "deadline" || target.kind === "exam") {
    const u = urgencyFor(target.at, now);
    if (u !== "calm") return URGENCY_COLOR[u];
  }
  const subject = target.subjectId ? subjects[target.subjectId] : undefined;
  return subject ? `var(--${subject.color})` : "var(--accent)";
}

const KIND_LABEL: Record<ReminderTarget["kind"], string> = {
  class: "Class",
  exam: "Exam",
  deadline: "Due",
  custom: "Reminder",
};
export const kindLabel = (k: ReminderTarget["kind"]) => KIND_LABEL[k];

/**
 * "14 min", "2h 15m", "3d", "now" with the headline number rolling.
 * `fixed`: the Pulse capsule. The digits never tween their width and the whole thing sits in a
 * box with room for "5h 59m", so a ticking minute never makes the capsule re-measure itself.
 */
export function Until({ target, now, className = "", fixed = false }: { target: number; now: number; className?: string; fixed?: boolean }) {
  const p = untilParts(target, now);
  if (p.now) return <span className={`${fixed ? "inline-block sm:min-w-[4.8em] text-left" : ""} ${className}`}>now</span>;
  return (
    <span className={`inline-flex items-baseline gap-[0.15em] ${fixed ? "tabular sm:min-w-[4.8em]" : ""} ${className}`}>
      {/* mono digits only in the capsule; in running text they take the line's own font ("4h 00m", not a slashed zero among sans letters) */}
      <RollingNumber value={p.value} fixedWidth={fixed} mono={fixed} />
      <span>{p.unit === "min" ? "min" : p.unit}</span>
      {p.rest !== undefined && (
        <span className="inline-flex items-baseline gap-[0.1em] pl-1 opacity-80">
          <RollingNumber value={p.rest} minDigits={2} fixedWidth={fixed} mono={fixed} />
          <span>m</span>
        </span>
      )}
    </span>
  );
}

/** Plain-text "until" for aria-labels. */
export function untilLabel(target: number, now: number): string {
  const p = untilParts(target, now);
  if (p.now) return "now";
  if (p.unit === "min") return `${p.value} minutes`;
  if (p.unit === "h") return p.rest !== undefined ? `${p.value} hours ${p.rest} minutes` : `${p.value} hours`;
  return `${p.value} days`;
}
