import type { Material, MaterialGroup, Note, Subject, SubjectColor } from "@/lib/db/types";
import { studyHref, subjectHref, subjectNotesHref } from "@/lib/routes";
import { docToText, makeSnippet, normalizeText, type Snippet } from "./text";

export type SearchKind = "subject" | "material" | "note";

export interface SearchEntry {
  id: string;
  kind: SearchKind;
  title: string;
  /** "Thermodynamics · Unit 4" */
  subtitle?: string;
  /** searchable body (notes), original case */
  text?: string;
  href: string;
  color?: SubjectColor;
  /** precomputed lower-case forms */
  _title: string;
  _sub: string;
  _text: string;
}

export interface SearchHit {
  entry: SearchEntry;
  score: number;
  snippet?: Snippet;
}

export interface SearchSource {
  subjects: Subject[];
  groups: MaterialGroup[];
  materials: Material[];
  notes: Note[];
}

const entry = (e: Omit<SearchEntry, "_title" | "_sub" | "_text">): SearchEntry => ({
  ...e,
  _title: normalizeText(e.title),
  _sub: normalizeText(e.subtitle ?? ""),
  _text: normalizeText(e.text ?? ""),
});

/** Everything searchable, built once per palette open from a repository snapshot. */
export function buildSearchIndex({ subjects, groups, materials, notes }: SearchSource): SearchEntry[] {
  const subjectById = new Map(subjects.map((s) => [s.id, s]));
  const groupById = new Map(groups.map((g) => [g.id, g]));
  const materialById = new Map(materials.map((m) => [m.id, m]));
  const out: SearchEntry[] = [];

  for (const s of subjects) {
    out.push(entry({ id: `s:${s.id}`, kind: "subject", title: s.name, subtitle: [s.code, s.faculty].filter(Boolean).join(" · ") || "Subject", href: subjectHref(s.id), color: s.color }));
  }
  for (const m of materials) {
    const s = subjectById.get(m.subjectId);
    if (!s) continue;
    const g = m.groupId ? groupById.get(m.groupId) : undefined;
    out.push(entry({ id: `m:${m.id}`, kind: "material", title: m.title, subtitle: [s.name, g?.name].filter(Boolean).join(" · "), href: studyHref(s.id, m.id), color: s.color }));
  }
  // every subject has a notes page, written in or not, so "notes thermo" always lands there
  const freeNote = new Map(notes.filter((n) => !n.materialId).map((n) => [n.subjectId, n]));
  for (const s of subjects) {
    const n = freeNote.get(s.id);
    const text = n ? docToText(n.doc) : "";
    out.push(entry({ id: n ? `n:${n.id}` : `sn:${s.id}`, kind: "note", title: `Notes: ${s.name}`, subtitle: s.name, text: text || undefined, href: subjectNotesHref(s.id), color: s.color }));
  }
  for (const n of notes) {
    if (!n.materialId) continue;
    const s = subjectById.get(n.subjectId);
    const m = materialById.get(n.materialId);
    if (!s || !m) continue;
    const text = docToText(n.doc);
    if (!text) continue;
    out.push(entry({ id: `n:${n.id}`, kind: "note", title: `Notes: ${m.title}`, subtitle: s.name, text, href: studyHref(s.id, m.id), color: s.color }));
  }
  return out;
}

const KIND_BONUS: Record<SearchKind, number> = { subject: 6, material: 3, note: 0 };

/** Score one entry for the query tokens (all must be found), or 0 for no match. */
function scoreEntry(e: SearchEntry, q: string, tokens: string[]): number {
  let score = 0;
  for (const t of tokens) {
    let s = 0;
    if (e._title === t) s = 100;
    else if (e._title.startsWith(t)) s = 80;
    else if (e._title.includes(` ${t}`)) s = 60;
    else if (e._title.includes(t)) s = 40;
    else if (e._sub.includes(t)) s = 20;
    else if (e._text.includes(t)) s = 8;
    if (s === 0) return 0;
    score += s;
  }
  if (e._title.startsWith(q)) score += 20; // the whole phrase leads the title
  return score + KIND_BONUS[e.kind];
}

/** Best matches first. Empty query → no results (the palette shows commands instead). */
export function searchEntries(entries: SearchEntry[], query: string, limit = 10): SearchHit[] {
  const q = normalizeText(query);
  if (!q) return [];
  const tokens = q.split(" ");
  const hits: SearchHit[] = [];
  for (const e of entries) {
    const score = scoreEntry(e, q, tokens);
    if (score === 0) continue;
    // show an excerpt only when the match is in the body (not already visible in the title)
    const inTitle = tokens.every((t) => e._title.includes(t) || e._sub.includes(t));
    hits.push({ entry: e, score, snippet: e.text && !inTitle ? makeSnippet(e.text, tokens) : undefined });
  }
  hits.sort((a, b) => b.score - a.score || a.entry.title.localeCompare(b.entry.title));
  return hits.slice(0, limit);
}
