"use client";

import { useEffect } from "react";
import { useClock } from "@/lib/clock";
import { resolveTheme, usePrefs } from "@/lib/prefs";
import { revealOrigin, revealTheme } from "@/lib/theme/reveal";
import { useMotionAllowed } from "@/lib/use-motion-allowed";

const EVERY_MS = 5 * 60_000;

/**
 * Keeps the Auto theme in step with the sun: every 5 minutes, and whenever the tab comes back
 * (visibilitychange, focus). Surfaces glide inside a family without any CSS transition (each
 * 5-minute step is tiny). A light/dark flip while the page is visible plays the circular reveal
 * from the dial's sun or the header toggle; a flip while hidden just happens.
 */
export function ThemeClock() {
  const allowed = useMotionAllowed();
  useEffect(() => {
    const run = () => {
      const p = usePrefs.getState();
      if (p.mode !== "auto") return;
      const now = Date.now() + useClock.getState().offsetMs;
      const flips = resolveTheme(p, now).theme !== p.theme;
      if (flips) revealTheme(() => usePrefs.getState().tick(now), revealOrigin(), allowed);
      else p.tick(now);
    };
    const id = setInterval(run, EVERY_MS);
    const onVis = () => document.visibilityState === "visible" && run();
    document.addEventListener("visibilitychange", onVis);
    window.addEventListener("focus", run);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("focus", run);
    };
  }, [allowed]);
  return null;
}
