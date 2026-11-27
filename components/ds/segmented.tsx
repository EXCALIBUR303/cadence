"use client";

import { motion } from "motion/react";
import { useId, useRef } from "react";
import { useTransition } from "@/lib/use-transition";

/**
 * Segmented control with a sliding selection pill (Motion UI "segmented-toggle",
 * ported). A real radio group: arrow keys move the selection, one tab stop.
 */
export function Segmented<T extends string | number>({
  label,
  options,
  value,
  onChange,
  format = (v) => String(v),
  size = "md",
}: {
  label: string;
  options: readonly T[];
  value: T;
  onChange: (v: T) => void;
  format?: (v: T) => string;
  /** "sm" fits a narrow panel: tighter padding, no minimum width */
  size?: "md" | "sm";
}) {
  const id = useId();
  const spring = useTransition("snappy");
  const refs = useRef<(HTMLButtonElement | null)[]>([]);

  const move = (delta: number) => {
    const i = options.indexOf(value);
    const next = (i + delta + options.length) % options.length;
    onChange(options[next]);
    refs.current[next]?.focus();
  };

  return (
    <div
      role="radiogroup"
      aria-label={label}
      className="inline-flex flex-wrap gap-1 rounded-pill border border-border bg-surface-1 p-1"
      onKeyDown={(e) => {
        if (e.key === "ArrowRight" || e.key === "ArrowDown") {
          e.preventDefault();
          move(1);
        } else if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
          e.preventDefault();
          move(-1);
        }
      }}
    >
      {options.map((o, i) => {
        const selected = o === value;
        return (
          <button
            key={String(o)}
            ref={(el) => {
              refs.current[i] = el;
            }}
            type="button"
            role="radio"
            aria-checked={selected}
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange(o)}
            className={`relative rounded-pill pointer-coarse:min-h-11 text-[13px] transition-colors ${size === "sm" ? "px-2.5 py-1.5" : "min-w-11 px-3 py-2 sm:px-3.5 sm:text-sm"} ${
              selected ? "text-accent-fg" : "text-text-muted hover:text-text"
            }`}
          >
            {selected && (
              <motion.span
                layoutId={`seg-${id}`}
                className="absolute inset-0 bg-accent"
                style={{ borderRadius: 999 }}
                transition={spring}
              />
            )}
            <span className="relative tabular">{format(o)}</span>
          </button>
        );
      })}
    </div>
  );
}
