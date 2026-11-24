"use client";

import { useCallback } from "react";
import { useFocus } from "@/lib/focus";
import type { FocusTarget } from "@/lib/focus-session";

/**
 * The focus timer as Study's top bar, Today's Focus tile and `/focus` use it: a thin reading of the
 * shared store (`lib/focus.ts`). The store is advanced once a second by `FocusTicker` in the shell,
 * and releases the reminder engine's hold itself, so nothing here owns an interval.
 */
export function useFocusTimer() {
  const timer = useFocus((s) => s.timer);
  const now = useFocus((s) => s.now);
  const target = useFocus((s) => s.target);
  const blocks = timer.blocks;
  return {
    timer,
    now,
    target,
    blocks,
    start: useCallback((t?: FocusTarget) => useFocus.getState().start(Date.now(), t), []),
    pause: useCallback(() => useFocus.getState().pause(Date.now()), []),
    resume: useCallback(() => useFocus.getState().resume(Date.now()), []),
    /** back to 25:00 (what was run is logged if it was a minute or more) */
    reset: useCallback(() => useFocus.getState().reset(Date.now()), []),
    /** skip the break */
    stop: useCallback(() => useFocus.getState().endBreak(Date.now()), []),
    setTarget: useCallback((t: FocusTarget) => useFocus.getState().setTarget(t), []),
  };
}
