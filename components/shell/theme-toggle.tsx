"use client";

import * as Tooltip from "@radix-ui/react-tooltip";
import { AnimatePresence, motion } from "motion/react";
import { useRef } from "react";
import { useClock } from "@/lib/clock";
import { usePrefs } from "@/lib/prefs";
import { revealTheme } from "@/lib/theme/reveal";
import { toggleCopy } from "@/lib/theme/toggle-copy";
import { useMotionAllowed } from "@/lib/use-motion-allowed";
import { MoonIcon, SunIcon } from "./icons";

/**
 * Sun ↔ moon. The new theme is revealed as a circle growing out of the button (`revealTheme`).
 * In Auto it holds the other family until the next sunrise or sunset, then the sun takes over
 * again; pressed while holding, it goes straight back to the sun.
 */
export function ThemeToggle() {
  const { mode, theme, hold, toggleTheme } = usePrefs();
  const allowed = useMotionAllowed();
  const ref = useRef<HTMLButtonElement>(null);
  const copy = toggleCopy(mode, theme, hold);

  const toggle = () => revealTheme(() => toggleTheme(Date.now() + useClock.getState().offsetMs), ref.current, allowed);

  return (
    <Tooltip.Provider delayDuration={400}>
      <Tooltip.Root>
        <Tooltip.Trigger asChild>
          <button
            ref={ref}
            type="button"
            data-theme-toggle=""
            onClick={toggle}
            aria-label={copy.label}
            className="grid size-9 place-items-center overflow-hidden rounded-pill border border-border bg-surface-1 text-text-muted transition-colors hover:bg-surface-2 hover:text-text"
          >
            <AnimatePresence mode="wait" initial={false}>
              <motion.span
                key={theme}
                initial={{ opacity: 0, rotate: allowed ? -60 : 0, scale: allowed ? 0.7 : 1 }}
                animate={{ opacity: 1, rotate: 0, scale: 1 }}
                exit={{ opacity: 0, rotate: allowed ? 60 : 0, scale: allowed ? 0.7 : 1, transition: { duration: 0.1 } }}
                transition={{ duration: 0.18, ease: "easeOut" }}
                className="grid place-items-center"
              >
                {theme === "light" ? <SunIcon /> : <MoonIcon />}
              </motion.span>
            </AnimatePresence>
          </button>
        </Tooltip.Trigger>
        <Tooltip.Portal>
          <Tooltip.Content
            side="bottom"
            sideOffset={6}
            className="surface-tip z-50 rounded-chip border border-border-strong bg-surface-3 px-2.5 py-1.5 text-xs text-text shadow-elev-3"
          >
            {copy.tip}
          </Tooltip.Content>
        </Tooltip.Portal>
      </Tooltip.Root>
    </Tooltip.Provider>
  );
}
