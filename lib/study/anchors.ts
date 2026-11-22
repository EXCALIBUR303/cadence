import { normalizeText } from "@/lib/search/text";

/**
 * Page anchors in notes (↗p.37). Typing "@p " inserts the current page; "@p37 " a
 * specific one. Pure helpers shared by the editor extension and tests.
 *
 * Since V2 stage 5 an anchor may also carry a `materialId` (and a `title` snapshot): a
 * cross-PDF anchor, made on the subject notes page, that opens that PDF at its page. An
 * anchor without `materialId` means "this PDF", exactly as before.
 */

/** Matches "@p" or "@p37" followed by a space, at the start of text or after whitespace. */
export const ANCHOR_TRIGGER = /(?:^|\s)(@p(\d{1,4})?)\s$/;

/** The page an "@p…" trigger resolves to, or null if it can't be anchored. */
export function resolveAnchorTrigger(match: RegExpMatchArray | string[], currentPage: number, pageCount: number): number | null {
  const explicit = match[2];
  const page = explicit ? Number(explicit) : currentPage;
  if (!Number.isFinite(page) || page < 1 || pageCount < 1) return null;
  return Math.min(pageCount, page);
}

/** "↗p.37" for this PDF; "↗ Lecture 4 · p.37" for another one. */
export const anchorLabel = (page: number, title?: string | null) => (title ? `↗ ${title} · p.${page}` : `↗p.${page}`);

/** The attributes a stored pageAnchor node carries. Old notes have only `page` (and maybe `y`). */
export interface AnchorAttrs {
  page?: unknown;
  y?: unknown;
  materialId?: unknown;
  title?: unknown;
}

export type AnchorTarget =
  | { kind: "page"; page: number; y?: number }
  | { kind: "pdf"; materialId: string; page: number; y?: number };

const pageOf = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v >= 1 ? Math.floor(v) : 1);
const yOf = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : undefined);

/**
 * Where clicking an anchor goes. An anchor to the PDF that is already open (or one with no
 * `materialId`, i.e. every anchor written before stage 5) scrolls this PDF; anything else
 * opens the other PDF.
 */
export function anchorTarget(attrs: AnchorAttrs, openMaterialId?: string): AnchorTarget {
  const page = pageOf(attrs.page);
  const y = yOf(attrs.y);
  const materialId = typeof attrs.materialId === "string" && attrs.materialId ? attrs.materialId : undefined;
  if (!materialId || materialId === openMaterialId) return { kind: "page", page, y };
  return { kind: "pdf", materialId, page, y };
}

/**
 * What the chip shows. `liveTitle` is the PDF's current title: `undefined` while unknown
 * (falls back to the stored snapshot), `null` when the PDF no longer exists.
 */
export function anchorView(attrs: AnchorAttrs, liveTitle?: string | null): { label: string; ariaLabel: string; missing: boolean } {
  const page = pageOf(attrs.page);
  const materialId = typeof attrs.materialId === "string" && attrs.materialId ? attrs.materialId : undefined;
  if (!materialId) return { label: anchorLabel(page), ariaLabel: `Go to page ${page}`, missing: false };
  const snapshot = typeof attrs.title === "string" && attrs.title ? attrs.title : "PDF";
  const missing = liveTitle === null;
  const title = liveTitle ?? snapshot;
  return {
    label: anchorLabel(page, title),
    // the spoken name starts with what is shown (WCAG 2.5.3, label in name), then says what it does
    ariaLabel: missing ? `${title} · p.${page}: this PDF is no longer on this device` : `${title} · p.${page}, open in Study Mode`,
    missing,
  };
}

/** Trim a highlight into a quote: collapse whitespace, cap the length on a word boundary. */
export function quoteText(raw: string, max = 600): string {
  const text = raw.replace(/\s+/g, " ").trim();
  if (text.length <= max) return text;
  const cut = text.slice(0, max);
  const lastSpace = cut.lastIndexOf(" ");
  return `${(lastSpace > max * 0.6 ? cut.slice(0, lastSpace) : cut).trimEnd()}…`;
}

type Walkable = { type?: string; attrs?: AnchorAttrs; content?: unknown[] };

function eachAnchor(doc: unknown, visit: (attrs: AnchorAttrs) => void) {
  const walk = (node: unknown) => {
    if (!node || typeof node !== "object") return;
    const n = node as Walkable;
    if (n.type === "pageAnchor" && n.attrs && typeof n.attrs.page === "number") visit(n.attrs);
    n.content?.forEach(walk);
  };
  walk(doc);
}

/**
 * Every anchored page of one PDF in a Tiptap JSON doc. In a material's own notes that is the
 * anchors without a `materialId` plus any that name it.
 */
export function anchoredPages(doc: unknown, materialId?: string): number[] {
  const out = new Set<number>();
  eachAnchor(doc, (a) => {
    const t = anchorTarget(a, materialId);
    if (t.kind === "page") out.add(t.page);
  });
  return [...out].sort((a, b) => a - b);
}

/** Cross-PDF anchors grouped by PDF: what the subject notes page lists beside each PDF. */
export function anchorsByMaterial(doc: unknown): Map<string, number[]> {
  const out = new Map<string, Set<number>>();
  eachAnchor(doc, (a) => {
    const t = anchorTarget(a);
    if (t.kind !== "pdf") return;
    if (!out.has(t.materialId)) out.set(t.materialId, new Set());
    out.get(t.materialId)!.add(t.page);
  });
  return new Map([...out].map(([id, pages]) => [id, [...pages].sort((a, b) => a - b)]));
}

/* ------------------------------------------------------------ "@" menu */

/** A PDF the "@" menu can point at. */
export interface AnchorPdf {
  id: string;
  title: string;
  pageCount: number;
  /** where the student stopped reading: the page an anchor gets when none is typed */
  lastPage: number;
}

export interface AnchorOption {
  materialId: string;
  title: string;
  page: number;
  pageCount: number;
  /** "Lecture 4 · p.12" */
  label: string;
}

/** "@lec 4 p12": words filter the titles, a "p12" / "p.12" token picks the page. */
export function parseAnchorQuery(query: string): { words: string[]; page?: number } {
  const words: string[] = [];
  let page: number | undefined;
  for (const tok of normalizeText(query).split(" ").filter(Boolean)) {
    const m = /^p\.?(\d{1,4})$/.exec(tok);
    if (m) page = Number(m[1]);
    else words.push(tok);
  }
  return { words, page };
}

/**
 * The rows of the "@" menu. Every word must appear in the title; titles that start with the
 * first word come first, then the rest in their original (unit) order. The page is the typed
 * one, clamped to the PDF, or the page last read.
 */
export function anchorOptions(pdfs: AnchorPdf[], query: string, limit = 6): AnchorOption[] {
  const { words, page } = parseAnchorQuery(query);
  if (words.length > 6) return []; // a sentence, not a search: let the menu go quiet
  const scored: { pdf: AnchorPdf; rank: number; i: number }[] = [];
  pdfs.forEach((pdf, i) => {
    const title = normalizeText(pdf.title);
    if (!words.every((w) => title.includes(w))) return;
    const rank = words.length === 0 ? 0 : title.startsWith(words[0]) ? 0 : title.includes(` ${words[0]}`) ? 1 : 2;
    scored.push({ pdf, rank, i });
  });
  scored.sort((a, b) => a.rank - b.rank || a.i - b.i);
  return scored.slice(0, limit).map(({ pdf }) => {
    const max = Math.max(1, pdf.pageCount);
    const p = Math.min(max, Math.max(1, page ?? (pdf.lastPage || 1)));
    return { materialId: pdf.id, title: pdf.title, page: p, pageCount: pdf.pageCount, label: `${pdf.title} · p.${p}` };
  });
}
