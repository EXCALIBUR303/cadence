import type { Hold, Theme, ThemeMode } from "@/lib/prefs";

const cap = (t: Theme) => (t === "light" ? "Light" : "Dark");

/**
 * Words for the header theme toggle. The accessible name always starts "Switch to <family> theme";
 * in Auto it says how long the switch lasts (PLAN_V2 §3.1: "Dark until sunset").
 */
export function toggleCopy(mode: ThemeMode, theme: Theme, hold: Hold | null): { next: Theme; label: string; tip: string } {
  const next: Theme = theme === "light" ? "dark" : "light";
  if (mode !== "auto") return { next, label: `Switch to ${next} theme`, tip: `${cap(next)} theme` };
  if (hold) return { next, label: `Switch to ${next} theme, back to the sun`, tip: `Back to the sun (${cap(next)})` };
  // unheld Auto: light means the sun is up, so the hold lasts until sunset (and vice versa)
  const until = theme === "light" ? "sunset" : "sunrise";
  return { next, label: `Switch to ${next} theme until ${until}`, tip: `${cap(next)} until ${until}` };
}
