"use client";

import * as Dialog from "@radix-ui/react-dialog";
import { AnimatePresence, motion } from "motion/react";
import { useTransition } from "@/lib/use-transition";
import { formatClock } from "@/lib/schedule/format";
import type { PresentedEvent } from "@/lib/schedule/reminders";
import { Until, kindLabel, untilLabel } from "./pulse-parts";
import { useFocusReturn } from "@/lib/use-focus-return";

/**
 * The only thing in Cadence that takes over the screen (blueprint §B4 "interrupt"):
 * exam morning, a deadline ≤30 min from due and not done, or a user alarm.
 * Radix Dialog gives the focus trap, Esc and aria for free.
 */
export function InterruptSheet({
  event,
  now,
  onDismiss,
  onSnooze,
  onComplete,
}: {
  event: PresentedEvent | undefined;
  now: number;
  onDismiss: (e: PresentedEvent) => void;
  onSnooze: (e: PresentedEvent) => void;
  onComplete: (e: PresentedEvent) => void;
}) {
  const enter = useTransition("smooth");
  const focusReturn = useFocusReturn();
  return (
    <Dialog.Root open={!!event} onOpenChange={(open) => !open && event && onDismiss(event)}>
      <AnimatePresence>
        {event && (
          <Dialog.Portal forceMount key={event.key}>
            <Dialog.Overlay asChild forceMount>
              <motion.div
                className="fixed inset-0 z-50 grid place-items-center bg-black/55 p-4 backdrop-blur-sm"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0, transition: { duration: 0.12 } }}
                transition={{ duration: 0.2 }}
              >
                <Dialog.Content asChild forceMount aria-describedby="interrupt-desc" {...focusReturn}>
                  <motion.div
                    className="w-full max-w-md rounded-panel border border-border-strong bg-surface-2 p-6 shadow-elev-3"
                    initial={{ opacity: 0, y: 16, scale: 0.97 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 8, scale: 0.98, transition: { duration: 0.14 } }}
                    transition={enter}
                  >
                    <p className="font-mono text-xs uppercase tracking-widest" style={{ color: "var(--urgency-now)" }}>
                      {kindLabel(event.target.kind)}
                    </p>
                    <Dialog.Title className="mt-2 font-display text-3xl leading-tight">{headline(event)}</Dialog.Title>
                    <Dialog.Description id="interrupt-desc" className="mt-2 text-text-muted">
                      {detail(event, now)}
                    </Dialog.Description>

                    <div className="mt-6 flex flex-wrap items-center gap-2">
                      {event.target.kind === "deadline" ? (
                        <button type="button" className={primary} onClick={() => onComplete(event)}>
                          Mark done
                        </button>
                      ) : (
                        <button type="button" className={primary} onClick={() => onDismiss(event)}>
                          Got it
                        </button>
                      )}
                      <button type="button" className={secondary} onClick={() => onSnooze(event)}>
                        Snooze 10 min
                      </button>
                      {event.target.kind === "deadline" && (
                        <button type="button" className={`${secondary} ml-auto`} onClick={() => onDismiss(event)}>
                          Dismiss
                        </button>
                      )}
                    </div>
                  </motion.div>
                </Dialog.Content>
              </motion.div>
            </Dialog.Overlay>
          </Dialog.Portal>
        )}
      </AnimatePresence>
    </Dialog.Root>
  );

  function headline(e: PresentedEvent): React.ReactNode {
    const t = e.target;
    if (t.kind === "deadline") {
      return (
        <>
          {t.title} is due in <Until target={t.at} now={now} className="text-accent" />
        </>
      );
    }
    if (t.kind === "exam") return `${t.title} is today`;
    return t.title;
  }

  function detail(e: PresentedEvent, at: number): string {
    const t = e.target;
    if (t.kind === "exam") return `Starts at ${formatClock(t.at)}${t.detail ? ` · ${t.detail}` : ""}. That's ${untilLabel(t.at, at)} from now.`;
    if (t.kind === "deadline") return `Due at ${formatClock(t.at)}. Still not marked done.`;
    return `Scheduled for ${formatClock(t.at)}.`;
  }
}

const primary =
  "rounded-pill bg-accent px-5 py-2 text-sm font-medium text-accent-fg transition-transform active:scale-[0.97]";
const secondary =
  "rounded-pill border border-border-strong px-4 py-2 text-sm text-text-muted transition-colors hover:bg-surface-3 hover:text-text active:scale-[0.97]";
