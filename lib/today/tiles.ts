import { format } from "date-fns";
import { dayKey, focusBlocks, ratio, revisionProgress, semesterProgress, weeklyActivity, type SemesterProgress, type Tally } from "@/lib/analytics";
import type { ID, Subject } from "@/lib/db/types";
import type { TileInputs } from "./extras";

/**
 * The numbers behind Today's tiles (docs/v3 §6.2). Every one comes from `lib/analytics`, the same
 * functions the Progress page uses, so a tile and its chart cannot disagree. Where there is
 * nothing to show, the tile says so (`null` or an empty list), and never draws zeros as data.
 */
type SubjectLite = Pick<Subject, "id" | "name" | "color">;

export interface SemesterTile {
  time: SemesterProgress;
  revision: Tally;
}
export interface AcademicTile {
  /** units with every PDF revised, of the units that have any PDF */
  completed: number;
  total: number;
  /** the share of those units, or null with no units yet */
  share: number | null;
}
export interface OverviewSlice {
  subjectId: ID | null;
  name: string;
  color: string;
  /** PDFs revised in it */
  revised: number;
  /** its own revised share, or null with no PDFs */
  share: number | null;
}
export interface WeekTileDay {
  key: string;
  label: string;
  minutes: number;
  blocks: number;
  isToday: boolean;
}
export interface RecentMaterial {
  id: ID;
  title: string;
  subjectId: ID;
  subject: string;
  color: string;
  unit?: string;
  revised: boolean;
  lastOpenedAt: number;
}

export interface TodayTiles {
  semester?: SemesterTile;
  academic?: AcademicTile;
  /** at most four slices (the three subjects with the most PDFs, then "Others"); empty with nothing revised */
  overview: OverviewSlice[];
  /** the last 7 days, oldest first; `any` is false while there is no reading at all */
  week: { days: WeekTileDay[]; any: boolean };
  recent: RecentMaterial[];
}

export const EMPTY_TILES: TodayTiles = { overview: [], week: { days: [], any: false }, recent: [] };

export function buildTiles(i: { now: number; subjects: SubjectLite[]; tiles?: TileInputs }): TodayTiles {
  const t = i.tiles;
  if (!t) return EMPTY_TILES;
  const rev = revisionProgress(i.subjects, t.groups, t.materials);
  const colorOf = (s: SubjectLite) => `var(--${s.color})`;
  const subjectById = new Map(i.subjects.map((s) => [s.id, s]));

  const semester: SemesterTile | undefined = t.semester ? { time: semesterProgress(t.semester, i.now), revision: rev.overall } : undefined;

  // a unit is complete when every PDF in it is revised
  const units = rev.subjects.flatMap((s) => s.units).filter((u) => u.tally.total > 0);
  const completed = units.filter((u) => u.tally.revised === u.tally.total).length;
  const academic: AcademicTile | undefined = units.length ? { completed, total: units.length, share: completed / units.length } : undefined;

  // the donut: the three subjects with the most PDFs, and everything else together
  const ranked = rev.subjects.filter((s) => s.tally.total > 0).sort((a, b) => b.tally.total - a.tally.total || a.name.localeCompare(b.name));
  const top = ranked.slice(0, 3);
  const rest = ranked.slice(3);
  const overview: OverviewSlice[] = [];
  if (rev.overall.revised > 0) {
    for (const s of top) overview.push({ subjectId: s.subjectId, name: s.name, color: `var(--${s.color})`, revised: s.tally.revised, share: ratio(s.tally) });
    if (rest.length) {
      const revised = rest.reduce((n, s) => n + s.tally.revised, 0);
      const total = rest.reduce((n, s) => n + s.tally.total, 0);
      overview.push({ subjectId: null, name: "Others", color: "var(--text-faint)", revised, share: total ? revised / total : null });
    }
  }

  const activity = weeklyActivity(t.sessions, i.now, 7);
  const blocks = focusBlocks(t.focus, i.now, 7);
  const today = dayKey(i.now);
  const days: WeekTileDay[] = activity.map((d, n) => ({ key: d.key, label: format(d.day, "EEEEE"), minutes: d.minutes, blocks: blocks[n]?.blocks ?? 0, isToday: d.key === today }));

  // the PDFs most recently opened, newest first, each once, only ones that still exist
  const groupName = new Map(t.groups.map((g) => [g.id, g.name]));
  const matById = new Map(t.materials.map((m) => [m.id, m]));
  const seen = new Set<ID>();
  const recent: RecentMaterial[] = [];
  for (const s of [...t.sessions].sort((a, b) => b.startedAt - a.startedAt)) {
    const m = matById.get(s.materialId);
    const subject = m ? subjectById.get(m.subjectId) : undefined;
    if (!m || !subject || m.kind !== "pdf" || seen.has(m.id)) continue;
    seen.add(m.id);
    recent.push({ id: m.id, title: m.title, subjectId: m.subjectId, subject: subject.name, color: colorOf(subject), unit: m.groupId ? groupName.get(m.groupId) : undefined, revised: m.revisionState === "revised", lastOpenedAt: s.startedAt });
    if (recent.length === 3) break;
  }

  return { semester, academic, overview, week: { days, any: days.some((d) => d.minutes > 0 || d.blocks > 0) }, recent };
}

/** The Next class tile (docs/v3 §6.2). */
export interface NextClass {
  subjectId: ID;
  title: string;
  color: string;
  start: number;
  /** unknown for a class on a later day (the Register only knows when the next one starts) */
  end?: number;
  room?: string;
  /** now: in class; soon: later today; later: another day this week; first: the first class of the day shown */
  state: "now" | "soon" | "later" | "first";
  /** whole minutes until it starts, for "soon" */
  minutes?: number;
}

type ClassLike = { subjectId: ID; title: string; color: string; start: number; end: number; room?: string; status?: string };
type DeckLike = { id: ID; name: string; color: string; nextClass?: { at: number; room?: string } };

/**
 * Today: the class in progress, else the next one today, else the next one on another day this
 * week. Another day: that day's first class. Skipped classes never count.
 */
export function nextClass(i: { now: number; viewing: boolean; classes: ClassLike[]; subjects: DeckLike[] }): NextClass | undefined {
  const live = i.classes.filter((c) => c.status !== "cancelled").sort((a, b) => a.start - b.start);
  const pick = (c: ClassLike, state: NextClass["state"]): NextClass => ({
    subjectId: c.subjectId,
    title: c.title,
    color: c.color,
    start: c.start,
    end: c.end,
    room: c.room,
    state,
    minutes: state === "soon" ? Math.max(1, Math.ceil((c.start - i.now) / 60_000)) : undefined,
  });
  if (i.viewing) return live[0] ? pick(live[0], "first") : undefined;
  const current = live.find((c) => c.start <= i.now && i.now < c.end);
  if (current) return pick(current, "now");
  const upcoming = live.find((c) => c.start > i.now);
  if (upcoming) return pick(upcoming, "soon");
  const later = i.subjects.filter((s) => s.nextClass && s.nextClass.at > i.now).sort((a, b) => a.nextClass!.at - b.nextClass!.at)[0];
  return later ? { subjectId: later.id, title: later.name, color: `var(--${later.color})`, start: later.nextClass!.at, room: later.nextClass!.room, state: "later" } : undefined;
}

/** What a Register row shows beyond its progress: the PDF to study next and the three it last touched. */
export interface RegisterExtra {
  /** the first PDF in reading order still to revise */
  next?: { id: ID; title: string };
  /** up to three PDFs, most recently opened first (then newest added), for the unfolded row */
  recent: { id: ID; title: string }[];
}

export function registerExtras(tiles: TileInputs | undefined, subjectIds: ID[]): Record<ID, RegisterExtra> {
  const out: Record<ID, RegisterExtra> = {};
  if (!tiles) return out;
  const order = new Map(tiles.groups.map((g) => [g.id, g.order]));
  const lastOpen = new Map<ID, number>();
  for (const s of tiles.sessions) lastOpen.set(s.materialId, Math.max(lastOpen.get(s.materialId) ?? 0, s.startedAt));
  for (const id of subjectIds) {
    const pdfs = tiles.materials.filter((m) => m.subjectId === id && m.kind === "pdf");
    if (!pdfs.length) continue;
    const rank = (m: (typeof pdfs)[number]) => (m.groupId !== undefined ? (order.get(m.groupId) ?? Infinity) : Infinity);
    const reading = [...pdfs].sort((a, b) => (rank(a) === rank(b) ? a.order - b.order : rank(a) < rank(b) ? -1 : 1));
    const next = reading.find((m) => m.revisionState !== "revised");
    const recent = [...pdfs].sort((a, b) => (lastOpen.get(b.id) ?? 0) - (lastOpen.get(a.id) ?? 0) || b.createdAt - a.createdAt).slice(0, 3);
    out[id] = { next: next ? { id: next.id, title: next.title } : undefined, recent: recent.map((m) => ({ id: m.id, title: m.title })) };
  }
  return out;
}
