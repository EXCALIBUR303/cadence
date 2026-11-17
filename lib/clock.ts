"use client";

import { useSyncExternalStore } from "react";
import { create } from "zustand";

/**
 * App clock. Everything time-dependent (Pulse, Today) reads `useNow()` instead of
 * `Date.now()` so dev pages can shift time to exercise reminders. In production
 * the offset is always 0.
 *
 * One shared interval drives every subscriber (a plain external store), so adding
 * more clock consumers costs nothing.
 */
type ClockState = {
  offsetMs: number;
  setOffset: (ms: number) => void;
};

const KEY = "cadence:dev-clock-offset";
const TICK_MS = 10_000;

export const useClock = create<ClockState>((set) => ({
  offsetMs: 0,
  setOffset: (offsetMs) => {
    try {
      if (offsetMs) localStorage.setItem(KEY, String(offsetMs));
      else localStorage.removeItem(KEY);
    } catch {
      /* ignore */
    }
    // refresh the real-time base too so the shifted clock is exact immediately
    refresh();
    set({ offsetMs });
  },
}));

/** Restore a saved dev offset (client only, development builds only). */
export function restoreDevClock() {
  if (process.env.NODE_ENV === "production") return;
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) useClock.setState({ offsetMs: Number(raw) || 0 });
  } catch {
    /* ignore */
  }
}

// ---- shared ticking real-time base -------------------------------------------------
let base = 0; // 0 on the server; set the moment the first client subscriber arrives
const listeners = new Set<() => void>();
let timer: ReturnType<typeof setInterval> | undefined;

function refresh() {
  base = Date.now();
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (listeners.size === 1) {
    refresh();
    timer = setInterval(refresh, TICK_MS);
  } else {
    listener();
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0 && timer) {
      clearInterval(timer);
      timer = undefined;
    }
  };
}

const getSnapshot = () => base;
const getServerSnapshot = () => 0;

/** Current app time (epoch ms), refreshed every 10 s. `0` during server render. */
export function useNow(): number {
  const real = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const offset = useClock((s) => s.offsetMs);
  return real + offset;
}
