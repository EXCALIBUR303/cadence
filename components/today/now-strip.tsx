"use client";

import * as Dialog from "@radix-ui/react-dialog";
import { format } from "date-fns";
import { AnimatePresence, motion } from "motion/react";
import { useState, type ReactNode } from "react";
import { solarTimes } from "@/lib/sun/solar";
import { usePrefs } from "@/lib/prefs";
import { formatClock } from "@/lib/schedule/format";
import { useSurface } from "@/lib/surfaces";
import { useFocusReturn } from "@/lib/use-focus-return";
import { angleOf } from "@/lib/today/instrument-geometry";
import type { NextClass } from "@/lib/today/tiles";

const V = 56;
const C = V / 2;
const R = 22;
/** a point on the mini ring (degrees clockwise from the top; noon at the top, midnight at the bottom) */
const at = (deg: number): [number, number] => [C + R * Math.sin((deg * Math.PI) / 180), C - R * Math.cos((deg * Math.PI) / 180)];
const miniArc = (a0: number, a1: number) => {
  const sweep = (((a1 - a0) % 360) + 360) % 360;
  const [x0, y0] = at(a0);
  const [x1, y1] = at(a0 + Math.min(sweep, 359.99));
  return `M${x0.toFixed(2)} ${y0.toFixed(2)}A${R} ${R} 0 ${sweep > 180 ? 1 : 0} 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`;
};

/**
 * The phone's masthead (docs/v3 §6.2): not the whole dial squeezed small, but a Now strip. A 56 px
 * mini-arc of the day with the sun at the real time, the time, and the next class (which jumps to
 * the Ribbon). The full dial is one tap away in a sheet. Another day shows its date and its count
 * of classes, with no sun and no time. Phones only (`md:hidden`).
 */
export function NowStrip({
  now,
  viewing,
  next,
  classCount,
  hasTimetable,
  dial,
}: {
  now: number;
  viewing: boolean;
  next?: NextClass;
  classCount: number;
  hasTimetable: boolean;
  /** the full Instrument, shown in the sheet */
  dial: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const surface = useSurface("sheet");
  const focusReturn = useFocusReturn();
  const location = usePrefs((s) => s.location);
  const sun = solarTimes(now, location?.lat ?? null, location?.lon ?? null);
  const up = now >= sun.rise && now < sun.set;
  const [sx, sy] = at(angleOf(now, now));
  const line = viewing
    ? hasTimetable ? `${classCount || "No"} ${classCount === 1 ? "class" : "classes"}` : "Nothing on it yet"
    : next
      ? next.state === "now"
        ? `In ${next.title} now`
        : `Next ${next.state === "later" ? format(next.start, "EEE") + " " : ""}${formatClock(next.start)} · ${next.title}`
      : hasTimetable ? "No more classes" : "Add your timetable";

  return (
    <div data-now-strip className="flex items-center gap-3 rounded-card border border-border bg-surface-2 px-3 py-2.5 md:hidden">
      <svg viewBox={`0 0 ${V} ${V}`} className="size-14 shrink-0" aria-hidden>
        <circle cx={C} cy={C} r={R} fill="none" stroke="var(--border-strong)" strokeWidth={4} opacity={0.6} />
        {!viewing && <path d={miniArc(angleOf(sun.rise, now), angleOf(sun.set, now))} fill="none" stroke="var(--urgency-near)" strokeWidth={4} opacity={0.5} />}
        {!viewing && <circle cx={sx} cy={sy} r={up ? 4 : 3.5} fill={up ? "var(--urgency-near)" : "var(--text-muted)"} />}
      </svg>
      <div className="flex min-w-0 flex-1 flex-col">
        <span className="tabular font-display text-2xl leading-none" data-now-time>{viewing ? format(now, "EEE d MMM") : formatClock(now)}</span>
        {next || viewing ? (
          <a href="#ribbon" className="truncate pt-1 pointer-coarse:flex pointer-coarse:min-h-11 pointer-coarse:items-center pointer-coarse:pt-0 text-xs text-text-muted underline-offset-4 hover:underline" data-now-next>{line}</a>
        ) : (
          <span className="truncate pt-1 text-xs text-text-muted" data-now-next>{line}</span>
        )}
      </div>
      <Dialog.Root open={open} onOpenChange={setOpen}>
        <Dialog.Trigger className="shrink-0 rounded-pill border border-border-strong px-3 text-xs text-text-muted transition-colors hover:bg-surface-1 hover:text-text pointer-coarse:min-h-11">Full dial</Dialog.Trigger>
        <AnimatePresence>
          {open && (
            <Dialog.Portal forceMount>
              <Dialog.Overlay asChild forceMount>
                <motion.div className="fixed inset-0 z-50 bg-black/45" {...surface.scrim} />
              </Dialog.Overlay>
              <Dialog.Content asChild forceMount aria-describedby={undefined} {...focusReturn}>
                <motion.div className="fixed inset-x-0 bottom-0 z-50 flex max-h-[92dvh] flex-col gap-4 overflow-y-auto surface-l4 rounded-t-panel border border-border-strong p-5 pb-8" data-top="" {...surface.panel}>
                  <div className="flex items-center justify-between">
                    <Dialog.Title className="type-label">{viewing ? "The day" : "Today"}, as a dial</Dialog.Title>
                    <Dialog.Close className="rounded-pill px-3 py-1 text-sm text-text-muted hover:bg-surface-2 pointer-coarse:min-h-11">Close</Dialog.Close>
                  </div>
                  <div className="mx-auto w-full max-w-xs">{dial}</div>
                </motion.div>
              </Dialog.Content>
            </Dialog.Portal>
          )}
        </AnimatePresence>
      </Dialog.Root>
    </div>
  );
}
