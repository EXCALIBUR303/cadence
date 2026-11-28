"use client";

import { createContext, useCallback, useContext, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { useMotionAllowed } from "@/lib/use-motion-allowed";

/** What a landing's timeline hands to the frame so Skip intro and Replay can drive it. */
export type TimelineControls = { skip: () => void; replay: () => void };

type Landing = {
  /** Reduced motion: the OS, Cadence's own switch, or `?motion=reduced` (the gallery's Motion toggle). */
  reduced: boolean;
  /** has the intro finished (or been skipped)? */
  done: boolean;
  setDone: (done: boolean) => void;
  register: (controls: TimelineControls | null) => void;
  controls: { current: TimelineControls | null };
  /**
   * A landing that plays its own hand-off (the Desk → Gate) puts it here; every Enter button on
   * the page then runs it on a plain click instead of the iris alone. Null: the iris, as before.
   */
  entry: { current: ((origin: { x: number; y: number }) => void) | null };
};

const Ctx = createContext<Landing | null>(null);

/** `?motion=reduced` lets the gallery preview the reduced version without touching the real preference. */
const noSubscribe = () => () => {};
function useQueryReduced(): boolean {
  return useSyncExternalStore(
    noSubscribe,
    () => new URLSearchParams(window.location.search).get("motion") === "reduced",
    () => false,
  );
}

export function LandingProvider({ children }: { children: ReactNode }) {
  const allowed = useMotionAllowed();
  const queryReduced = useQueryReduced();
  const [done, setDone] = useState(false);
  const controls = useRef<TimelineControls | null>(null);
  const entry = useRef<((origin: { x: number; y: number }) => void) | null>(null);
  // stable: effects that register controls must not re-run just because `done` changed
  const register = useCallback((c: TimelineControls | null) => {
    controls.current = c;
  }, []);
  const value = useMemo<Landing>(() => ({ reduced: !allowed || queryReduced, done, setDone, register, controls, entry }), [allowed, queryReduced, done, register]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useLanding(): Landing {
  const v = useContext(Ctx);
  if (!v) throw new Error("useLanding must be used inside <LandingFrame>");
  return v;
}
