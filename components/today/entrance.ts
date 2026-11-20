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

export function useEntrance(flight: boolean): { play: boolean } {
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
  return { play: shouldPlayEntrance({ flight, seen, motionAllowed }) };
}
