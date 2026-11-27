"use client";

import * as Tooltip from "@radix-ui/react-tooltip";
import { motion } from "motion/react";
import Link from "next/link";
import { tweens } from "@/lib/motion";
import { subjectHref, unitAnchor } from "@/lib/routes";
import type { RailExam } from "@/lib/today/model";
import { useTransition } from "@/lib/use-transition";

/**
 * One tick per unit in the exam's scope, each filled by how much of that unit is revised.
 * Hover or focus a tick for the unit's name, its PDF count and what to read next; click to
 * jump to that unit on the subject page. A newly completed unit sweeps in (the "ink" fill).
 */
export function UnitTicks({ exam, enter = false }: { exam: RailExam; enter?: boolean }) {
  const ink = useTransition(tweens.ink);
  return (
    <Tooltip.Provider delayDuration={90} skipDelayDuration={300}>
      <ul className="flex gap-1.5" aria-label={`Units for ${exam.subject}`}>
        {exam.units.map((u, i) => {
          const done = u.total > 0 && u.revised === u.total;
          return (
            <li key={u.groupId} className="min-w-0 flex-1">
              <Tooltip.Root>
                <Tooltip.Trigger asChild>
                  <Link
                    href={`${subjectHref(exam.subjectId)}#${unitAnchor(u.groupId)}`}
                    aria-label={`${u.name}: ${u.revised} of ${u.total} ${u.total === 1 ? "PDF" : "PDFs"} revised`}
                    className="group block rounded-chip py-2.5 outline-offset-0 pointer-coarse:py-[18px]"
                  >
                    <span className="relative block h-2 overflow-hidden rounded-pill bg-surface-3 transition-[height] duration-150 group-hover:h-2.5 group-focus-visible:h-2.5">
                      <motion.span
                        className="absolute inset-0 origin-left"
                        style={{ background: exam.color }}
                        initial={enter ? { scaleX: 0 } : false}
                        animate={{ scaleX: u.total === 0 ? 0 : u.revised / u.total }}
                        transition={enter ? { ...ink, delay: 0.3 + i * 0.04 } : ink}
                      />
                    </span>
                  </Link>
                </Tooltip.Trigger>
                <Tooltip.Portal>
                  <Tooltip.Content
                    side="top"
                    sideOffset={4}
                    className="surface-tip z-50 max-w-60 rounded-card border border-border-strong bg-surface-3 px-3 py-2 text-xs shadow-elev-3"
                  >
                    <p className="font-medium text-text">{u.name}</p>
                    <p className="tabular mt-0.5 text-text-muted">
                      {u.total === 0 ? "No PDFs yet" : `${u.revised} of ${u.total} ${u.total === 1 ? "PDF" : "PDFs"} revised`}
                    </p>
                    {u.next ? (
                      <p className="mt-0.5 truncate text-text-muted">Next: {u.next.title.replace(/\.pdf$/i, "")}</p>
                    ) : (
                      u.total > 0 && done && <p className="mt-0.5 text-text-muted">All revised</p>
                    )}
                  </Tooltip.Content>
                </Tooltip.Portal>
              </Tooltip.Root>
            </li>
          );
        })}
      </ul>
    </Tooltip.Provider>
  );
}
