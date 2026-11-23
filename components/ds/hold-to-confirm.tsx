"use client";

import { motion } from "motion/react";
import { useEffect, useRef, useState } from "react";

/**
 * Press and hold to confirm a destructive action (Motion UI "hold-to-confirm", ported
 * onto Cadence tokens). Works with a pointer or with Space/Enter held down. The label
 * changes while holding so progress is also readable without the animated fill.
 */
export function HoldToConfirm({
  label,
  holdingLabel = "Keep holding…",
  onConfirm,
  holdMs = 1000,
}: {
  label: string;
  holdingLabel?: string;
  onConfirm: () => void;
  holdMs?: number;
}) {
  const [holding, setHolding] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => () => clearTimeout(timer.current), []);

  const start = () => {
    if (timer.current) return;
    setHolding(true);
    timer.current = setTimeout(() => {
      timer.current = undefined;
      setHolding(false);
      onConfirm();
    }, holdMs);
  };
  const cancel = () => {
    clearTimeout(timer.current);
    timer.current = undefined;
    setHolding(false);
  };

  return (
    <button
      type="button"
      onPointerDown={start}
      onPointerUp={cancel}
      onPointerLeave={cancel}
      onPointerCancel={cancel}
      onKeyDown={(e) => {
        if ((e.key === " " || e.key === "Enter") && !e.repeat) {
          e.preventDefault();
          start();
        }
      }}
      onKeyUp={(e) => {
        if (e.key === " " || e.key === "Enter") cancel();
      }}
      onBlur={cancel}
      className="relative overflow-hidden rounded-pill border border-border-strong px-5 py-2.5 text-sm select-none"
      style={{ color: "var(--danger)" }}
    >
      <motion.span
        aria-hidden
        className="absolute inset-0 origin-left"
        style={{ background: "color-mix(in oklab, var(--danger) 22%, transparent)" }}
        initial={false}
        animate={{ scaleX: holding ? 1 : 0 }}
        transition={holding ? { duration: holdMs / 1000, ease: "linear" } : { duration: 0.15 }}
      />
      <span className="relative">{holding ? holdingLabel : label}</span>
    </button>
  );
}
