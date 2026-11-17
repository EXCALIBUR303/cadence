"use client";

import { useCallback, useEffect, useState } from "react";
import { useFocus } from "@/lib/focus";
import { IDLE, isFocusing, pause, resume, startFocus, stop, tick, type FocusTimer } from "./focus-timer";

/**
 * React wrapper around the pure focus-timer machine. Ticks once a second only while
 * a block or break is running, mirrors "focusing" into `useFocus` (so the reminder
 * engine queues nudges) and always releases it when Study Mode closes.
 */
export function useFocusTimer() {
  const [timer, setTimer] = useState<FocusTimer>(IDLE);
  const [now, setNow] = useState(0);
  const running = timer.phase === "focus" || timer.phase === "break";

  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => {
      const t = Date.now();
      setNow(t);
      setTimer((prev) => tick(prev, t));
    }, 1000);
    return () => clearInterval(id);
  }, [running]);

  const focusing = isFocusing(timer);
  useEffect(() => {
    useFocus.getState().setActive(focusing);
  }, [focusing]);
  useEffect(() => () => useFocus.getState().setActive(false), []);

  const act = useCallback((fn: (t: FocusTimer, now: number) => FocusTimer) => {
    const t = Date.now();
    setNow(t);
    setTimer((prev) => fn(prev, t));
  }, []);

  return {
    timer,
    now,
    start: useCallback(() => act((t, n) => startFocus(t, n)), [act]),
    pause: useCallback(() => act(pause), [act]),
    resume: useCallback(() => act(resume), [act]),
    stop: useCallback(() => act((t) => stop(t)), [act]),
  };
}
