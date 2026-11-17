"use client";

import { createContext, useContext, useEffect } from "react";
import { restoreDevClock } from "@/lib/clock";
import { useReminders, type ReminderFeed } from "@/lib/reminders/use-reminders";

const Ctx = createContext<ReminderFeed | null>(null);

/** One reminder feed for the whole shell, so the Pulse and pages never double-poll. */
export function ReminderProvider({ children }: { children: React.ReactNode }) {
  const feed = useReminders();
  useEffect(() => {
    restoreDevClock();
  }, []);
  return <Ctx.Provider value={feed}>{children}</Ctx.Provider>;
}

export function useReminderFeed(): ReminderFeed {
  const v = useContext(Ctx);
  if (!v) throw new Error("useReminderFeed must be used inside <ReminderProvider>");
  return v;
}
