"use client";

import { create } from "zustand";
import type { AccentKey } from "@/lib/db/types";
import { skyCore, type Sky } from "@/lib/theme/sky-core";
import { SKY_VARS } from "@/lib/theme/sky-vars";

/** The family actually on screen. */
export type Theme = "dark" | "light";
/** What the student chose. `auto` follows the sun (PLAN_V2 §3.1). */
export type ThemeMode = Theme | "auto";
/** Rounded to 1° (about 100 km) before it is ever stored. */
export type Place = { lat: number; lon: number };
/** In Auto, the header toggle holds the other family until the next sunrise or sunset. */
export type Hold = { theme: Theme; until: number };

type Saved = { mode: ThemeMode; hold: Hold | null; location: Place | null; reducedMotion: boolean; accent: AccentKey };

type Prefs = Saved & {
  /** Effective family: derived from mode, hold and the sun. */
  theme: Theme;
  /** The sun right now (refreshed by `ThemeClock`). */
  sky: Sky | null;
  hydrate: () => void;
  /** Recompute the sun-driven theme at `now` (epoch ms). Returns the effective theme. */
  tick: (now: number) => Theme;
  setMode: (m: ThemeMode) => void;
  /** Light/Dark switch: picks a manual mode, or in Auto holds the other family until the next flip. */
  setTheme: (t: Theme) => void;
  /** The header toggle: the other family (held, in Auto), or back to the sun if already held. */
  toggleTheme: (now?: number) => void;
  setLocation: (p: Place) => void;
  forgetLocation: () => void;
  setReducedMotion: (v: boolean) => void;
  /** Field accent (blueprint §B1). Stored here as well as on the user so it paints before data loads. */
  setAccent: (a: AccentKey) => void;
};

const KEY = "cadence:prefs";
const ACCENTS: AccentKey[] = ["iris", "terracotta", "rose", "teal"];

type Stored = Partial<Saved> & { theme?: unknown };

function read(): Stored {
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

const round1 = (p: Place): Place => ({ lat: Math.round(p.lat), lon: Math.round(p.lon) });

/**
 * Stored prefs → current shape. A saved `theme: "light" | "dark"` (before Auto existed) becomes
 * that mode, untouched. Nothing saved → Auto (the first-visit default since PLAN_V2).
 */
export function migratePrefs(s: Stored, osReducedMotion: boolean): Saved {
  const legacy = s.theme === "dark" || s.theme === "light" ? s.theme : null;
  const mode: ThemeMode = s.mode === "auto" || s.mode === "dark" || s.mode === "light" ? s.mode : (legacy ?? "auto");
  const loc = s.location && Number.isFinite(s.location.lat) && Number.isFinite(s.location.lon) ? round1(s.location) : null;
  const hold = s.hold && (s.hold.theme === "dark" || s.hold.theme === "light") && Number.isFinite(s.hold.until) ? s.hold : null;
  return {
    mode,
    hold: mode === "auto" ? hold : null,
    location: loc,
    reducedMotion: typeof s.reducedMotion === "boolean" ? s.reducedMotion : osReducedMotion,
    accent: s.accent && ACCENTS.includes(s.accent) ? s.accent : "iris",
  };
}

/** What should be on screen at `now`, and whether a hold has run out. Pure. */
export function resolveTheme(p: Saved, now: number): { theme: Theme; sky: Sky | null; hold: Hold | null; sunVars: boolean } {
  if (p.mode !== "auto") return { theme: p.mode, sky: null, hold: null, sunVars: false };
  const sky = skyCore(now, p.location?.lat ?? null, p.location?.lon ?? null);
  const hold = p.hold && now < p.hold.until ? p.hold : null;
  if (hold) return { theme: hold.theme, sky, hold, sunVars: false };
  return { theme: sky.dark ? "dark" : "light", sky, hold: null, sunVars: true };
}

function apply(p: Saved, r: ReturnType<typeof resolveTheme>) {
  const el = document.documentElement;
  el.dataset.theme = r.theme;
  // the sun's surfaces, written as inline variables; a manual or held theme uses the stylesheet's
  for (const name of SKY_VARS) {
    const v = r.sunVars && r.sky ? r.sky.vars[name] : undefined;
    if (v) el.style.setProperty(name, v);
    else el.style.removeProperty(name);
  }
  if (r.sky) el.dataset.sky = r.sunVars ? r.sky.phase : "held";
  else delete el.dataset.sky;
  if (p.reducedMotion) el.dataset.motion = "reduced";
  else delete el.dataset.motion;
  if (p.accent !== "iris") el.dataset.accent = p.accent;
  else delete el.dataset.accent;
}

export const usePrefs = create<Prefs>((set, get) => {
  const saved = (): Saved => {
    const { mode, hold, location, reducedMotion, accent } = get();
    return { mode, hold, location, reducedMotion, accent };
  };
  /** Apply a change at `now`, persist it, and publish the derived state. */
  const commit = (patch: Partial<Saved>, now = Date.now()) => {
    const next = { ...saved(), ...patch };
    const r = resolveTheme(next, now);
    next.hold = r.hold; // an expired hold is dropped
    apply(next, r);
    write(next);
    set({ ...next, theme: r.theme, sky: r.sky });
    return r.theme;
  };
  return {
    mode: "auto",
    hold: null,
    location: null,
    reducedMotion: false,
    accent: "iris",
    theme: "light",
    sky: null,
    hydrate: () => {
      const next = migratePrefs(read(), window.matchMedia("(prefers-reduced-motion: reduce)").matches);
      set(next);
      commit({});
    },
    tick: (now) => commit({}, now),
    setMode: (mode) => commit({ mode, hold: null }),
    setTheme: (t) => {
      const { mode, theme } = get();
      if (mode === "auto") {
        if (t !== theme) get().toggleTheme(Date.now());
      } else commit({ mode: t, hold: null });
    },
    toggleTheme: (now = Date.now()) => {
      const { mode, hold, theme, sky } = get();
      const other: Theme = theme === "light" ? "dark" : "light";
      if (mode !== "auto") return void commit({ mode: other }, now);
      if (hold) return void commit({ hold: null }, now); // back to the sun
      const s = sky ?? resolveTheme(saved(), now).sky!;
      commit({ hold: { theme: other, until: s.next } }, now);
    },
    setLocation: (p) => commit({ location: round1(p) }),
    forgetLocation: () => commit({ location: null }),
    setReducedMotion: (reducedMotion) => commit({ reducedMotion }),
    setAccent: (accent) => commit({ accent }),
  };
});
