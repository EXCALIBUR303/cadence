"use client";

import { create } from "zustand";

/**
 * Which inbox items have been seen, kept in this browser only (like the reminders already shown),
 * so the bell's count means "new since you last looked". Opening the inbox replaces the list with
 * what is in it, so ids of things long gone drop out by themselves. Clearing site data resets it,
 * which at worst shows today's items as new once.
 */
const KEY = "cadence:inbox-seen";

function read(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "[]") as unknown;
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

interface SeenState {
  seen: string[];
  /** false until the stored list has been read on the client (so the first paint shows no badge) */
  ready: boolean;
  load: () => void;
  markSeen: (ids: readonly string[]) => void;
}

export const useInboxSeen = create<SeenState>((set, get) => ({
  seen: [],
  ready: false,
  load: () => {
    if (!get().ready) set({ seen: read(), ready: true });
  },
  markSeen: (ids) => {
    const prev = get().seen;
    if (ids.length === prev.length && ids.every((id, i) => id === prev[i])) return;
    const next = [...ids];
    set({ seen: next, ready: true });
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
    } catch {
      /* storage unavailable: the count simply comes back after a reload */
    }
  },
}));
