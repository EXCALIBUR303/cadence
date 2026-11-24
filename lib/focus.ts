"use client";

import { create } from "zustand";
import type { FocusLogEntry } from "@/lib/db/types";
import { getRepositories } from "@/lib/repositories";
import { completedBlock, resetBlock, type FocusTarget } from "@/lib/focus-session";
import { IDLE, isFocusing, pause as pauseT, resume as resumeT, startFocus, stop as stopT, tick as tickT, type FocusTimer } from "@/lib/study/focus-timer";

/**
 * The one focus timer (docs/v3 §6.5). Study's top bar, Today's Focus tile and `/focus` all drive
 * and read this, so a block started in one shows in the others. `FocusTicker` (mounted once in the
 * shell) advances it each second. The reminder engine reads `active` so non-urgent nudges queue
 * while a block runs (blueprint §D2).
 *
 * A finished block is written to `focusLog` as completed; one reset part-way is written as
 * stopped early (if it ran at least a minute). The pure rules are in `lib/focus-session.ts`.
 */
export interface FocusState {
  active: boolean;
  setActive: (v: boolean) => void;
  timer: FocusTimer;
  /** the last instant the timer was read (a tick or a button press), for the digits */
  now: number;
  target: FocusTarget;
  /** when the running block was first started (resume keeps it) */
  blockStartedAt?: number;
  /** when the last block finished, so the break can say "Block 2 of 4 done" */
  completedAt?: number;
  setTarget: (t: FocusTarget) => void;
  start: (now: number, target?: FocusTarget) => void;
  pause: (now: number) => void;
  resume: (now: number) => void;
  /** discard the block in progress (logging what ran, if it ran a minute) and return to 25:00 */
  reset: (now: number) => void;
  /** leave the break without starting another block */
  endBreak: (now: number) => void;
  tick: (now: number) => void;
  /** restore a timer saved for this tab (a reload mid-block) */
  hydrate: (s: Pick<FocusState, "timer" | "target" | "blockStartedAt" | "completedAt">) => void;
}

const write = (entry: FocusLogEntry | undefined) => {
  if (!entry) return;
  void getRepositories().focusLog.add(entry).catch(() => undefined);
};

const withActive = (timer: FocusTimer) => ({ timer, active: isFocusing(timer) });

export const useFocus = create<FocusState>((set, get) => ({
  active: false,
  setActive: (active) => set({ active }),
  timer: IDLE,
  now: 0,
  target: {},
  setTarget: (target) => set({ target }),
  start: (now, target) => {
    const s = get();
    const timer = startFocus(s.timer, now);
    set({ ...withActive(timer), now, blockStartedAt: now, completedAt: undefined, ...(target ? { target } : {}) });
  },
  pause: (now) => set({ ...withActive(pauseT(get().timer, now)), now }),
  resume: (now) => set({ ...withActive(resumeT(get().timer, now)), now }),
  reset: (now) => {
    const s = get();
    if (s.blockStartedAt !== undefined) write(resetBlock(crypto.randomUUID(), s.blockStartedAt, s.timer, now, s.target));
    set({ ...withActive(stopT(s.timer)), now, blockStartedAt: undefined, completedAt: undefined });
  },
  endBreak: (now) => set({ ...withActive(stopT(get().timer)), now, completedAt: undefined }),
  tick: (now) => {
    const s = get();
    const next = tickT(s.timer, now);
    if (s.timer.phase === "focus" && next.phase === "break") {
      if (s.blockStartedAt !== undefined) write(completedBlock(crypto.randomUUID(), s.blockStartedAt, s.timer.endsAt, s.target));
      set({ ...withActive(next), now, completedAt: s.timer.endsAt, blockStartedAt: undefined });
    } else set({ ...withActive(next), now });
  },
  hydrate: (saved) => set({ ...saved, active: isFocusing(saved.timer) }),
}));
