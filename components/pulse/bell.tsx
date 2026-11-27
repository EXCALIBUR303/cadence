"use client";

import * as Popover from "@radix-ui/react-popover";
import { useState } from "react";
import { BellIcon } from "@/components/shell/icons";
import { useInbox } from "./reminder-provider";
import { PulseInbox, useMarkSeenWhile } from "./pulse-inbox";

/** The count on the bell, the sidebar's Pulse item and More: nothing at zero, "9+" past nine. */
export function UnseenBadge({ className = "" }: { className?: string }) {
  const { unseen } = useInbox();
  if (unseen === 0) return null;
  return (
    <span data-unseen={unseen} className={`tabular grid min-w-[1.15rem] place-items-center rounded-pill bg-accent-soft px-1 text-[11px] font-medium leading-[1.15rem] text-accent ${className}`}>
      {unseen > 9 ? "9+" : unseen}
    </span>
  );
}

/** The bell in the top bar: opens the inbox as a popover. Opening it marks what is there as seen. */
export function Bell() {
  const [open, setOpen] = useState(false);
  const { unseen } = useInbox();
  useMarkSeenWhile(open);
  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger
        aria-label={unseen > 0 ? `Inbox, ${unseen} new` : "Inbox"}
        className="hit relative grid size-9 shrink-0 place-items-center rounded-pill border border-border bg-surface-1 text-text-muted transition-colors hover:bg-surface-2 hover:text-text"
      >
        <BellIcon />
        {unseen > 0 && (
          <span aria-hidden className="absolute -right-1 -top-1">
            <UnseenBadge />
          </span>
        )}
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          align="end"
          sideOffset={8}
          collisionPadding={12}
          aria-label="Pulse inbox"
          className="surface-pop surface-l4 z-50 max-h-[min(34rem,80dvh)] w-[min(26rem,calc(100vw-1.5rem))] overflow-y-auto rounded-card border border-border-strong p-2 outline-none"
        >
          <PulseInbox variant="popover" onNavigate={() => setOpen(false)} />
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
