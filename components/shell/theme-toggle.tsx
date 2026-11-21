"use client";

import { AnimatePresence, motion } from "motion/react";
import { useRef } from "react";
import { usePrefs } from "@/lib/prefs";
import { useMotionAllowed } from "@/lib/use-motion-allowed";
import { MoonIcon, SunIcon } from "./icons";

/**
 * Sun ↔ moon. The new theme is revealed as a circle growing out of the button (the View
 * Transitions API, `clip-path` on the new snapshot, 450 ms). Browsers without it, and
 * reduced motion, swap instantly. The choice is stored by `usePrefs` exactly as the
 * "Light theme" item in the settings menu stores it.
 */
export function ThemeToggle() {
  const theme = usePrefs((s) => s.theme);
  const setTheme = usePrefs((s) => s.setTheme);
  const allowed = useMotionAllowed();
  const ref = useRef<HTMLButtonElement>(null);
  const next = theme === "light" ? "dark" : "light";

  const toggle = () => {
    const doc = document as Document & { startViewTransition?: (cb: () => void) => { ready: Promise<void>; finished: Promise<void> } };
    if (!allowed || !doc.startViewTransition || !ref.current) return setTheme(next);

    const r = ref.current.getBoundingClientRect();
    const x = r.left + r.width / 2;
    const y = r.top + r.height / 2;
    const radius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
    const root = document.documentElement;
    root.dataset.themeSwap = ""; // CSS: no crossfade, no body colour transition, while it runs
    const t = doc.startViewTransition(() => setTheme(next)); // setTheme writes data-theme synchronously
    void t.ready
      .then(() =>
        root.animate(
          { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
          { duration: 450, easing: "cubic-bezier(0.16, 1, 0.3, 1)", pseudoElement: "::view-transition-new(root)" },
        ),
      )
      .catch(() => {});
    void t.finished.finally(() => delete root.dataset.themeSwap);
  };

  return (
    <button
      ref={ref}
      type="button"
      onClick={toggle}
      aria-label={`Switch to ${next} theme`}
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
  );
}
