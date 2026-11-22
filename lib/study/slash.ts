/**
 * Slash-menu catalogue (blueprint §D1: slash commands, math, code, checklist). The
 * editor maps each id to a Tiptap command; this file stays framework-free so the
 * filtering is unit-tested.
 */
export type SlashId =
  | "h1"
  | "h2"
  | "h3"
  | "bullet"
  | "numbered"
  | "checklist"
  | "quote"
  | "code"
  | "math"
  | "mathBlock"
  | "anchor"
  | "divider";

export interface SlashItem {
  id: SlashId;
  title: string;
  hint: string;
  keywords: string[];
}

export const SLASH_ITEMS: SlashItem[] = [
  { id: "h1", title: "Heading 1", hint: "Big section title", keywords: ["title", "h1", "heading"] },
  { id: "h2", title: "Heading 2", hint: "Section", keywords: ["subtitle", "h2", "heading"] },
  { id: "h3", title: "Heading 3", hint: "Small heading", keywords: ["h3", "heading"] },
  { id: "bullet", title: "Bullet list", hint: "- item", keywords: ["ul", "list", "unordered", "bullets"] },
  { id: "numbered", title: "Numbered list", hint: "1. item", keywords: ["ol", "list", "ordered", "steps"] },
  { id: "checklist", title: "Checklist", hint: "[ ] to-do", keywords: ["todo", "task", "check", "checkbox"] },
  { id: "quote", title: "Quote", hint: "> quote", keywords: ["blockquote", "cite"] },
  { id: "code", title: "Code", hint: "``` block", keywords: ["code", "snippet", "pre"] },
  { id: "math", title: "Math", hint: "Inline formula", keywords: ["latex", "equation", "formula", "katex", "inline"] },
  { id: "mathBlock", title: "Math block", hint: "Centred equation", keywords: ["latex", "equation", "display", "katex", "block"] },
  { id: "anchor", title: "Page anchor", hint: "↗ current page · or type @p", keywords: ["page", "link", "anchor", "pdf", "ref"] },
  { id: "divider", title: "Divider", hint: "---", keywords: ["hr", "rule", "line", "separator"] },
];

/**
 * On the subject notes page there is no "current page": the anchor command links a page of
 * any PDF in the subject instead, through the "@" menu.
 */
const CROSS_PDF_ANCHOR: SlashItem = {
  id: "anchor",
  title: "Link a PDF page",
  hint: "Pick a PDF · or type @",
  keywords: ["page", "link", "anchor", "pdf", "ref", "mention"],
};

/** Prefix match on the title first, then keyword/substring matches. */
export function filterSlash(query: string, opts: { crossPdf?: boolean } = {}): SlashItem[] {
  const items = opts.crossPdf ? SLASH_ITEMS.map((i) => (i.id === "anchor" ? CROSS_PDF_ANCHOR : i)) : SLASH_ITEMS;
  const q = query.trim().toLowerCase();
  if (!q) return items;
  const starts = items.filter((i) => i.title.toLowerCase().startsWith(q));
  const rest = items.filter(
    (i) => !starts.includes(i) && (i.title.toLowerCase().includes(q) || i.keywords.some((k) => k.startsWith(q))),
  );
  return [...starts, ...rest];
}
