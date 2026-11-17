/**
 * Study Mode layout maths — pure, so it is unit-tested (blueprint §D1).
 */

export type StudyLayout = "split" | "pdf" | "notes";

/** Divider snap points for the PDF pane, in percent. 60/40 is the default. */
export const SPLIT_SNAPS = [50, 60, 70] as const;
export const SPLIT_DEFAULT = 60;
/** Within this many percent of a snap point, a released divider snaps to it. */
export const SNAP_RANGE = 4;
export const SPLIT_MIN = 30;
export const SPLIT_MAX = 75;

/** Snap a released divider position to the nearest snap point, if close enough. */
export function snapSplit(pct: number): number {
  const clamped = Math.min(SPLIT_MAX, Math.max(SPLIT_MIN, pct));
  let best = clamped;
  let bestDist = Infinity;
  for (const s of SPLIT_SNAPS) {
    const d = Math.abs(clamped - s);
    if (d <= SNAP_RANGE && d < bestDist) {
      best = s;
      bestDist = d;
    }
  }
  return Math.round(best * 10) / 10;
}

const CYCLE: StudyLayout[] = ["split", "pdf", "notes"];
/** ⌘\ cycles Split → PDF only → Notes only → Split. */
export function nextLayout(current: StudyLayout): StudyLayout {
  return CYCLE[(CYCLE.indexOf(current) + 1) % CYCLE.length];
}

/** Per-material memory: split position and layout (blueprint: "Remember per material"). */
export interface StudyPrefs {
  split: number;
  layout: StudyLayout;
  /** user zoom on top of fit-width (1 = fit width) */
  zoom: number;
}

export const DEFAULT_STUDY_PREFS: StudyPrefs = { split: SPLIT_DEFAULT, layout: "split", zoom: 1 };
export const ZOOM_STEPS = [0.6, 0.75, 0.9, 1, 1.15, 1.3, 1.5, 1.75, 2] as const;

export function stepZoom(zoom: number, dir: 1 | -1): number {
  const i = ZOOM_STEPS.findIndex((z) => Math.abs(z - zoom) < 0.001);
  if (i === -1) {
    // off-grid value: move to the nearest step in the requested direction
    const next = dir > 0 ? ZOOM_STEPS.find((z) => z > zoom) : [...ZOOM_STEPS].reverse().find((z) => z < zoom);
    return next ?? zoom;
  }
  return ZOOM_STEPS[Math.min(ZOOM_STEPS.length - 1, Math.max(0, i + dir))];
}

/** Parse stored prefs defensively: anything malformed falls back to the default. */
export function parseStudyPrefs(raw: string | null | undefined): StudyPrefs {
  if (!raw) return DEFAULT_STUDY_PREFS;
  try {
    const v = JSON.parse(raw) as Partial<StudyPrefs>;
    const split = typeof v.split === "number" && v.split >= SPLIT_MIN && v.split <= SPLIT_MAX ? v.split : SPLIT_DEFAULT;
    const layout = v.layout && CYCLE.includes(v.layout) ? v.layout : "split";
    const zoom = typeof v.zoom === "number" && v.zoom >= ZOOM_STEPS[0] && v.zoom <= ZOOM_STEPS[ZOOM_STEPS.length - 1] ? v.zoom : 1;
    return { split, layout, zoom };
  } catch {
    return DEFAULT_STUDY_PREFS;
  }
}

export const studyPrefsKey = (materialId: string) => `cadence:study:${materialId}`;
