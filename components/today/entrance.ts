"use client";

import { useEffect, useState } from "react";
import { useMotionAllowed } from "@/lib/use-motion-allowed";

const KEY = "cadence:entrance-played";

/**
 * The entrance sequence plays once per browser session, on the first live visit to
 * Today. Never in onboarding's hand-off (`flight`: that frame is already a performance),
 * never when it has been seen, never with reduced motion.
 */
export function shouldPlayEntrance({ flight, seen, motionAllowed }: { flight: boolean; seen: boolean; motionAllowed: boolean }): boolean {
  return !flight && !seen && motionAllowed;
}

function readSeen(): boolean {
  try {
    return sessionStorage.getItem(KEY) === "1";
  } catch {
    return true; // storage blocked: don't risk replaying on every visit
  }
}

/** The whole sequence is over by here (the last step starts at 520 ms and takes under 500). */
export const ENTRANCE_TOTAL_MS = 1300;

/**
 * `play`: decided once, at mount, whether this visit gets the entrance (stable: safe to hand to
 * RevealText and to `initial` props). `playing`: true only while the sequence runs, then false,
 * so things that mount later (a new exam season, a filtered list) never inherit its delays.
 */
export function useEntrance(flight: boolean): { play: boolean; playing: boolean } {
  const motionAllowed = useMotionAllowed();
  // decided once, at mount: flipping the flag below must not cancel the sequence mid-play
  const [seen] = useState(readSeen);
  useEffect(() => {
    // flight counts as seen too, so Today doesn't replay right after the hand-off
    try {
      sessionStorage.setItem(KEY, "1");
    } catch {
      /* storage blocked */
    }
  }, []);
  const play = shouldPlayEntrance({ flight, seen, motionAllowed });
  const [over, setOver] = useState(false);
  useEffect(() => {
    if (!play) return;
    const id = setTimeout(() => setOver(true), ENTRANCE_TOTAL_MS);
    return () => clearTimeout(id);
  }, [play]);
  return { play, playing: play && !over };
}
