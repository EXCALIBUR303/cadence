/**
 * Page anchors in notes (↗p.37). Typing "@p " inserts the current page; "@p37 " a
 * specific one. Pure helpers shared by the editor extension and tests.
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

export const anchorLabel = (page: number) => `↗p.${page}`;

/** Trim a highlight into a quote: collapse whitespace, cap the length on a word boundary. */
export function quoteText(raw: string, max = 600): string {
  const text = raw.replace(/\s+/g, " ").trim();
  if (text.length <= max) return text;
  const cut = text.slice(0, max);
  const lastSpace = cut.lastIndexOf(" ");
  return `${(lastSpace > max * 0.6 ? cut.slice(0, lastSpace) : cut).trimEnd()}…`;
}

/** Collect every anchored page in a Tiptap JSON doc (used to show "pages you noted"). */
export function anchoredPages(doc: unknown): number[] {
  const out = new Set<number>();
  const walk = (node: unknown) => {
    if (!node || typeof node !== "object") return;
    const n = node as { type?: string; attrs?: { page?: unknown }; content?: unknown[] };
    if (n.type === "pageAnchor" && typeof n.attrs?.page === "number") out.add(n.attrs.page);
    n.content?.forEach(walk);
  };
  walk(doc);
  return [...out].sort((a, b) => a - b);
}
