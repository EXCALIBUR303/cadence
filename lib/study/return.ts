"use client";

import { create } from "zustand";

/**
 * Which material card to land on when leaving Study Mode ("exit returns to the same
 * material card", blueprint Step 7). The card reads and clears it when it shows.
 */
export const useStudyReturn = create<{ materialId: string | null; set: (id: string | null) => void }>((set) => ({
  materialId: null,
  set: (materialId) => set({ materialId }),
}));
