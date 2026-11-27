"use client";

import Link from "next/link";
import { useEffect } from "react";
import { buttonClass } from "@/components/ds/button";
import { EmptyState } from "@/components/ds/empty-state";
import { cx } from "@/lib/cx";
import { getRepositories } from "@/lib/repositories";
import { subjectHref } from "@/lib/routes";
import { attentionIds, trimInbox, type InboxItem } from "@/lib/pulse/inbox";
import { useInboxSeen } from "@/lib/pulse/seen";
import { Until, kindLabel } from "./pulse-parts";
import { useInbox, useReminderFeed } from "./reminder-provider";

const TONE: Record<InboxItem["tone"], string> = {
  now: "var(--urgency-now)",
  near: "var(--urgency-near)",
  calm: "var(--text-faint)",
};

const act = buttonClass({ variant: "quiet", size: "sm" });

/** Opening the inbox, in either form, counts everything in it as seen; items that arrive while it stays open too. */
export function useMarkSeenWhile(open: boolean) {
  const { ready } = useReminderFeed();
  const { inbox } = useInbox();
  const markSeen = useInboxSeen((s) => s.markSeen);
  const ids = attentionIds(inbox);
  const signature = ids.join("|");
  useEffect(() => {
    if (open && ready) markSeen(signature ? signature.split("|") : []);
  }, [open, ready, signature, markSeen]);
}

function Row({ item, compact }: { item: InboxItem; compact: boolean }) {
  const { now, subjects, snooze, skipClass } = useReminderFeed();
  const color = item.subjectId && subjects[item.subjectId] ? `var(--${subjects[item.subjectId].color})` : TONE[item.tone];
  const title = item.subjectId ? (
    <Link href={subjectHref(item.subjectId)} className="hit relative rounded-chip font-medium underline-offset-4 hover:underline focus-visible:underline">
      {item.title}
    </Link>
  ) : (
    <span className="font-medium">{item.title}</span>
  );
  const e = item.event;
  return (
    <li data-inbox-item={item.id} data-section={item.section} className="flex flex-col gap-2 rounded-card px-3 py-2.5 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
      <div className="flex min-w-0 items-start gap-2.5">
        <span aria-hidden className="mt-[0.4rem] size-2 shrink-0 rounded-pill" style={{ background: color }} />
        <div className="min-w-0 text-sm leading-snug">
          <p className="flex flex-wrap items-baseline gap-x-2">
            {title}
            <span className="text-xs text-text-faint">{kindLabel(item.kind)}</span>
          </p>
          <p className="text-text-muted">
            {item.subject && <span>{item.subject} · </span>}
            {item.text}
            {item.countdown && item.at > now && (
              <span className="whitespace-nowrap">
                {" · in "}
                <Until target={item.at} now={now} className="text-text" />
              </span>
            )}
            {item.detail ? ` · ${item.detail}` : ""}
          </p>
        </div>
      </div>
      {(item.deadlineId || e) && (
        <div className={cx("flex flex-wrap gap-2 pl-[1.125rem] sm:pl-0", compact && "sm:shrink-0")}>
          {item.deadlineId && (
            <button type="button" className={act} onClick={() => void getRepositories().deadlines.setDone(item.deadlineId!, true)}>
              Mark done
            </button>
          )}
          {e && item.kind === "class" && item.section !== "held" && (
            <button type="button" className={act} onClick={() => void skipClass(e)}>
              Skipping
            </button>
          )}
          {e && item.section !== "held" && (
            <button type="button" className={act} onClick={() => void snooze(e)}>
              Snooze 10m
            </button>
          )}
        </div>
      )}
    </li>
  );
}

/**
 * The Pulse inbox (docs/v3 §6.1, §6.7, A7): one component for the bell's popover and the `/pulse`
 * page. The popover shows the first few items and a way to the page; the page shows everything,
 * including today's finished classes.
 */
export function PulseInbox({ variant, onNavigate }: { variant: "popover" | "page"; onNavigate?: () => void }) {
  const { ready, hasSemester } = useReminderFeed();
  const { inbox: full } = useInbox();
  const page = variant === "page";
  const inbox = page ? full : trimInbox(full, 5);
  const earlier = full.sections.find((s) => s.section === "earlier")?.items.length ?? 0;
  const hidden = full.total - earlier - inbox.total;

  if (!ready) return <p className="px-4 py-6 text-sm text-text-faint">Loading…</p>;
  if (!hasSemester) {
    return page ? (
      <EmptyState title="No schedule yet">Once your semester is set up, reminders for classes, exams and deadlines collect here.</EmptyState>
    ) : (
      <p className="px-4 py-6 text-sm text-text-muted">No schedule yet. Reminders appear once your semester is set up.</p>
    );
  }
  if (inbox.total === 0) {
    return page ? (
      <EmptyState title="Nothing needs you right now">Reminders for classes, exams and deadlines collect here as they come due.</EmptyState>
    ) : (
      <p className="px-4 py-6 text-sm text-text-muted">Nothing needs you right now.</p>
    );
  }
  return (
    <div className="flex flex-col gap-3" data-inbox={variant}>
      {inbox.sections.map((s) => (
        <section key={s.section} aria-labelledby={`inbox-${variant}-${s.section}`} data-inbox-section={s.section}>
          <h2 id={`inbox-${variant}-${s.section}`} className="type-label px-3 pb-1">
            {s.label}
          </h2>
          <ul className="flex flex-col">
            {s.items.map((it) => (
              <Row key={it.id} item={it} compact={!page} />
            ))}
          </ul>
        </section>
      ))}
      {!page && (
        <div className="flex items-center justify-between gap-3 border-t border-border px-3 pt-3 text-sm">
          <span className="text-text-faint">{hidden > 0 ? `${hidden} more` : ""}</span>
          <Link href="/pulse" onClick={onNavigate} className="rounded-chip text-text-muted underline-offset-4 hover:text-text hover:underline">
            Open the inbox
          </Link>
        </div>
      )}
    </div>
  );
}
