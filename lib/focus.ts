"use client";

import { create } from "zustand";

/**
 * Focus-timer state. Step 7 (Study Mode) drives it; the reminder engine reads it
 * so non-urgent nudges queue until the break (blueprint §D2).
 */
export const useFocus = create<{ active: boolean; setActive: (v: boolean) => void }>((set) => ({
  active: false,
  setActive: (active) => set({ active }),
}));
