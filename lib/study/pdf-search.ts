/**
 * ⌘F in Study Mode (PLAN_V2 §3.5): the pure part. A page's text items (as pdf.js extracts them,
 * one per text-layer span) become one searchable string that ignores case and accents, joins words
 * split across spans, and maps every searchable character back to its span and offset, so a match
 * can be painted over exactly the glyphs it covers. No DOM, no pdf.js: unit-tested.
 */

/** One pdf.js text item: what the text layer turns into one span. */
export interface TextItemLite {
  str: string;
  hasEOL: boolean;
  /** top of the item, in points from the top of the page */
  top: number;
}

export interface PageText {
  page: number;
  /** searchable text: lower case, accents stripped, runs of whitespace as one space */
  text: string;
  /** for each character of `text`: the item it came from (-1 for a space put in at a line end) */
  item: Int32Array;
  /** ...and the character offset inside that item's `str` */
  offset: Int32Array;
  /** each item's top, in points */
  tops: number[];
}

/** A run of characters inside one item (one span): `[from, to)` of its `str`. */
export interface MatchPart {
  item: number;
  from: number;
  to: number;
}

export interface PageMatch {
  /** `[start, end)` in `PageText.text` */
  start: number;
  end: number;
  parts: MatchPart[];
  /** where it starts on the page, in points from the top (for scrolling to it) */
  top: number;
}

/** A match by position: page (1-based) and its index on that page. Stable while more pages arrive. */
export interface MatchRef {
  page: number;
  n: number;
}

const MARKS = /\p{M}/gu;
const SPACE = /\s/u;

/** One character as search sees it: decomposed (ﬁ → fi, é → e + ◌́), marks dropped, lower case. */
export function foldChar(c: string): string {
  return c.normalize("NFKD").replace(MARKS, "").toLowerCase();
}

/** A query folded the same way as page text; "" when there is nothing to search for. */
export function foldQuery(q: string): string {
  let out = "";
  for (const c of q) {
    const f = SPACE.test(c) ? " " : foldChar(c);
    for (const ch of f) {
      const x = SPACE.test(ch) ? " " : ch;
      if (x === " " && (out === "" || out.endsWith(" "))) continue;
      out += x;
    }
  }
  return out.trimEnd();
}

/**
 * Build a page's searchable text. Items run together as they are (pdf.js already puts in the
 * spaces it sees between words, as their own items or inside `str`). A line end becomes a space,
 * except after a hyphen that ends a word: "entro-" + "py" on the next line reads "entropy", the
 * way pdf.js's own viewer finds it.
 */
export function buildPageText(page: number, items: TextItemLite[]): PageText {
  const chars: string[] = [];
  const item: number[] = [];
  const offset: number[] = [];
  const push = (ch: string, i: number, k: number) => {
    if (ch === " ") {
      if (chars.length === 0 || chars[chars.length - 1] === " ") return;
    }
    chars.push(ch);
    item.push(i);
    offset.push(k);
  };

  items.forEach((it, i) => {
    let k = 0;
    for (const c of it.str) {
      if (SPACE.test(c)) push(" ", i, k);
      else for (const ch of foldChar(c)) push(SPACE.test(ch) ? " " : ch, i, k);
      k += c.length;
    }
    if (!it.hasEOL) return;
    const last = chars.length - 1;
    const hyphenated = last > 0 && chars[last] === "-" && /\p{L}/u.test(chars[last - 1]);
    if (hyphenated) {
      chars.pop();
      item.pop();
      offset.pop();
    } else {
      push(" ", -1, 0);
    }
  });

  return {
    page,
    text: chars.join(""),
    item: Int32Array.from(item),
    offset: Int32Array.from(offset),
    tops: items.map((it) => it.top),
  };
}

/**
 * A page's text as people read it (case and accents kept), joined by the same rules as
 * `buildPageText`: items run together, a line end is a space unless it follows a word-ending
 * hyphen (which is dropped), and runs of whitespace become one space. This is what ⌘K stores.
 */
export function plainPageText(items: TextItemLite[]): string {
  let out = "";
  for (const it of items) {
    out += it.str.replace(/\s+/gu, " ");
    if (!it.hasEOL) continue;
    if (/\p{L}-$/u.test(out)) out = out.slice(0, -1);
    else out += " ";
  }
  return out.replace(/ {2,}/g, " ").trim();
}

/** Every non-overlapping match of an already folded query on a page, in reading order. */
export function findInPage(pt: PageText, folded: string): PageMatch[] {
  if (!folded) return [];
  const out: PageMatch[] = [];
  let from = 0;
  for (;;) {
    const start = pt.text.indexOf(folded, from);
    if (start < 0) break;
    const end = start + folded.length;
    out.push({ start, end, parts: partsOf(pt, start, end), top: topOf(pt, start, end) });
    from = end;
  }
  return out;
}

/** The spans a match covers, as `[from, to)` runs of each span's own text. */
export function partsOf(pt: PageText, start: number, end: number): MatchPart[] {
  const parts: MatchPart[] = [];
  for (let i = start; i < end; i++) {
    const it = pt.item[i];
    if (it < 0) continue; // the space standing in for a line end: nothing to paint
    const k = pt.offset[i];
    const last = parts[parts.length - 1];
    if (last && last.item === it) last.to = Math.max(last.to, k + 1);
    else parts.push({ item: it, from: k, to: k + 1 });
  }
  return parts;
}

function topOf(pt: PageText, start: number, end: number): number {
  for (let i = start; i < end; i++) if (pt.item[i] >= 0) return pt.tops[pt.item[i]] ?? 0;
  return 0;
}

/** All matches in document order. */
export function orderMatches(byPage: ReadonlyMap<number, readonly PageMatch[]>): MatchRef[] {
  const out: MatchRef[] = [];
  for (const page of [...byPage.keys()].sort((a, b) => a - b)) {
    const n = byPage.get(page)?.length ?? 0;
    for (let i = 0; i < n; i++) out.push({ page, n: i });
  }
  return out;
}

export function indexOfMatch(list: readonly MatchRef[], ref: MatchRef | null): number {
  if (!ref) return -1;
  return list.findIndex((m) => m.page === ref.page && m.n === ref.n);
}

/**
 * The first match to show: the first one at or after the reading position, wrapping to the
 * start of the PDF. "pending" while a page that could hold an earlier one hasn't been read yet,
 * so the choice never jumps once made; null when every page is read and nothing matched.
 */
export function pickStart(
  byPage: ReadonlyMap<number, readonly PageMatch[]>,
  scanned: ReadonlySet<number>,
  pageCount: number,
  from: number,
): MatchRef | null | "pending" {
  const start = Math.min(Math.max(1, from), Math.max(1, pageCount));
  for (let k = 0; k < pageCount; k++) {
    const page = ((start - 1 + k) % pageCount) + 1;
    if (!scanned.has(page)) return "pending";
    if ((byPage.get(page)?.length ?? 0) > 0) return { page, n: 0 };
  }
  return null;
}

/** The next (dir 1) or previous (dir -1) match, wrapping at either end. */
export function stepMatch(list: readonly MatchRef[], ref: MatchRef | null, dir: 1 | -1): MatchRef | null {
  if (list.length === 0) return null;
  const i = indexOfMatch(list, ref);
  if (i < 0) return list[dir === 1 ? 0 : list.length - 1];
  return list[(i + dir + list.length) % list.length];
}

/**
 * The order pages are read in: the reading position and the pages after it first (one batch,
 * read straight away), then the rest, wrapping round, in chunks for idle time.
 */
export function scanOrder(pageCount: number, from: number, chunk = 10): number[][] {
  if (pageCount <= 0) return [];
  const start = Math.min(Math.max(1, from), pageCount);
  const order = Array.from({ length: pageCount }, (_, k) => ((start - 1 + k) % pageCount) + 1);
  const out: number[][] = [];
  for (let i = 0; i < order.length; i += chunk) out.push(order.slice(i, i + chunk));
  return out;
}
