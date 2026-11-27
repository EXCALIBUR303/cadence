"use client";

import { PulseInbox, useMarkSeenWhile } from "./pulse-inbox";

/** `/pulse` (A7): the inbox as a page. Being here counts as having seen it. */
export function PulsePage() {
  useMarkSeenWhile(true);
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-8 pb-8" data-pulse-page>
      <header className="flex flex-col gap-1">
        <p className="font-display text-lg italic text-text-muted">What needs you</p>
        <h1 className="font-display text-[clamp(2.5rem,6vw,4rem)] leading-[0.98] tracking-[-0.02em]" style={{ fontWeight: 420 }}>Pulse</h1>
        <p className="max-w-2xl text-base text-text-muted">Reminders for classes, exams and deadlines, from now back to this morning. Change a reminder where you set the item up.</p>
      </header>
      <PulseInbox variant="page" />
    </div>
  );
}
