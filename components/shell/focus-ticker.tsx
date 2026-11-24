"use client";

import { useEffect } from "react";
import { useFocus } from "@/lib/focus";

const KEY = "cadence:focus";

/**
 * Advances the shared focus timer (once a second, only while a block or break is running) and
 * keeps it across a reload of the tab. Mounted once in the shell, so a block carries on while you
 * move between Today, Study and `/focus`. It renders nothing.
 */
export function FocusTicker() {
  const phase = useFocus((s) => s.timer.phase);
  const running = phase === "focus" || phase === "break";

  // restore a block saved for this tab (sessionStorage: it dies with the tab, as a block should)
  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(KEY);
      if (!raw) return;
      const s = JSON.parse(raw) as { timer?: { phase?: string }; target?: object; blockStartedAt?: number; completedAt?: number };
      if (s.timer && typeof s.timer.phase === "string" && s.timer.phase !== "idle") useFocus.getState().hydrate(s as never);
    } catch {
      // storage can be blocked; the timer just starts fresh
    }
  }, []);
  useEffect(() => {
    const save = () => {
      try {
        const { timer, target, blockStartedAt, completedAt } = useFocus.getState();
        sessionStorage.setItem(KEY, JSON.stringify({ timer, target, blockStartedAt, completedAt }));
      } catch {
        // ignore
      }
    };
    return useFocus.subscribe(save);
  }, []);

  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => useFocus.getState().tick(Date.now()), 1000);
    return () => clearInterval(id);
  }, [running]);
  return null;
}
