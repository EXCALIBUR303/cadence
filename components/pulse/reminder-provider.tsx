"use client";

import { createContext, useContext, useEffect, useMemo } from "react";
import { restoreDevClock } from "@/lib/clock";
import { buildInbox, unseenCount, type Inbox } from "@/lib/pulse/inbox";
import { useInboxSeen } from "@/lib/pulse/seen";
import { useReminders, type ReminderFeed } from "@/lib/reminders/use-reminders";

const Ctx = createContext<ReminderFeed | null>(null);
const InboxCtx = createContext<{ inbox: Inbox; unseen: number } | null>(null);

/** One reminder feed for the whole shell, so the Pulse and pages never double-poll. */
export function ReminderProvider({ children }: { children: React.ReactNode }) {
  const feed = useReminders();
  useEffect(() => {
    restoreDevClock();
  }, []);
  const { now, evaluation, queued, occurrences, subjects, ready } = feed;
  const inbox = useMemo(() => buildInbox({ now, evaluation, queued, occurrences, subjects }), [now, evaluation, queued, occurrences, subjects]);
  const seen = useInboxSeen((s) => s.seen);
  const seenReady = useInboxSeen((s) => s.ready);
  const load = useInboxSeen((s) => s.load);
  useEffect(() => load(), [load]);
  // nothing is "unseen" until both the data and the stored marker have been read
  const unseen = ready && seenReady ? unseenCount(inbox, seen) : 0;
  const inboxValue = useMemo(() => ({ inbox, unseen }), [inbox, unseen]);
  return (
    <Ctx.Provider value={feed}>
      <InboxCtx.Provider value={inboxValue}>{children}</InboxCtx.Provider>
    </Ctx.Provider>
  );
}

export function useReminderFeed(): ReminderFeed {
  const v = useContext(Ctx);
  if (!v) throw new Error("useReminderFeed must be used inside <ReminderProvider>");
  return v;
}

/** The Pulse inbox and how many of its items are new since it was last opened. */
export function useInbox(): { inbox: Inbox; unseen: number } {
  const v = useContext(InboxCtx);
  if (!v) throw new Error("useInbox must be used inside <ReminderProvider>");
  return v;
}
