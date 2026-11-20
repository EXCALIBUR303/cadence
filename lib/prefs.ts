"use client";

import { create } from "zustand";
import type { AccentKey } from "@/lib/db/types";

export type Theme = "dark" | "light";

type Saved = { theme: Theme; reducedMotion: boolean; accent: AccentKey };

type Prefs = Saved & {
  /** Read persisted/OS values once on the client. */
  hydrate: () => void;
  setTheme: (t: Theme) => void;
  setReducedMotion: (v: boolean) => void;
  /** Field accent (blueprint §B1). Stored here as well as on the user so it paints before data loads. */
  setAccent: (a: AccentKey) => void;
};

const KEY = "cadence:prefs";
const ACCENTS: AccentKey[] = ["iris", "terracotta", "rose", "teal"];

function read(): Partial<Saved> {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function write(p: Saved) {
  try {
    localStorage.setItem(KEY, JSON.stringify(p));
  } catch {
    /* storage unavailable — prefs just won't persist */
  }
}

function apply({ theme, reducedMotion, accent }: Saved) {
  const el = document.documentElement;
  el.dataset.theme = theme;
  if (reducedMotion) el.dataset.motion = "reduced";
  else delete el.dataset.motion;
  if (accent !== "iris") el.dataset.accent = accent;
  else delete el.dataset.accent;
}

export const usePrefs = create<Prefs>((set, get) => {
  const update = (patch: Partial<Saved>) => {
    const { theme, reducedMotion, accent } = get();
    const next = { theme, reducedMotion, accent, ...patch };
    apply(next);
    write(next);
    set(patch);
  };
  return {
    theme: "light",
    reducedMotion: false,
    accent: "iris",
    hydrate: () => {
      const saved = read();
      const next: Saved = {
        // a saved choice always wins; a first visit gets the light "Parchment" theme
        theme: saved.theme === "dark" || saved.theme === "light" ? saved.theme : "light",
        reducedMotion:
          saved.reducedMotion ?? window.matchMedia("(prefers-reduced-motion: reduce)").matches,
        accent: saved.accent && ACCENTS.includes(saved.accent) ? saved.accent : "iris",
      };
      apply(next);
      set(next);
    },
    setTheme: (theme) => update({ theme }),
    setReducedMotion: (reducedMotion) => update({ reducedMotion }),
    setAccent: (accent) => update({ accent }),
  };
});
