/**
 * Plain-text helpers for ⌘K search. Pure and unit-tested.
 */

/** Lower-case, accent-stripped, whitespace-collapsed: what both queries and haystacks are compared as. */
export function normalizeText(s: string): string {
  return s
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

interface DocNode {
  type?: string;
  text?: string;
  attrs?: { page?: unknown; latex?: unknown; title?: unknown };
  content?: DocNode[];
}

const BLOCKS = new Set(["paragraph", "heading", "blockquote", "listItem", "taskItem", "codeBlock", "bulletList", "orderedList", "taskList", "horizontalRule", "blockMath"]);

/**
 * The searchable text of a Tiptap JSON document: text nodes, page anchors as "p.37" (or
 * "Lecture 4 p.37" for one that points at another PDF),
 * math as its LaTeX, with a space between blocks so words never run together.
 */
export function docToText(doc: unknown): string {
  const out: string[] = [];
  const walk = (node: DocNode | undefined) => {
    if (!node || typeof node !== "object") return;
    if (typeof node.text === "string") out.push(node.text);
    else if (node.type === "pageAnchor" && typeof node.attrs?.page === "number") {
      // a cross-PDF anchor reads as its PDF's title, so "lecture 4" finds the note that points at it
      const title = typeof node.attrs.title === "string" && node.attrs.title ? `${node.attrs.title} ` : "";
      out.push(` ${title}p.${node.attrs.page} `);
    }
    else if ((node.type === "inlineMath" || node.type === "blockMath") && typeof node.attrs?.latex === "string") out.push(` ${node.attrs.latex} `);
    node.content?.forEach(walk);
    if (node.type && BLOCKS.has(node.type)) out.push(" ");
  };
  walk(doc as DocNode);
  return out.join("").replace(/\s+/g, " ").trim();
}

export interface Snippet {
  before: string;
  match: string;
  after: string;
}

/**
 * A short excerpt around the first place any query token occurs in `text` (`lead` characters
 * before it, `radius` after), split so the
 * UI can highlight `match`. Works on the original text (case/accents kept for display)
 * by searching a same-length lower-cased copy.
 */
export function makeSnippet(text: string, tokens: string[], radius = 36, lead = radius): Snippet | undefined {
  if (!text || tokens.length === 0) return undefined;
  const hay = text.toLowerCase();
  let at = -1;
  let len = 0;
  for (const t of tokens) {
    const i = hay.indexOf(t.toLowerCase());
    if (i !== -1 && (at === -1 || i < at)) {
      at = i;
      len = t.length;
    }
  }
  if (at === -1) return undefined;
  let start = Math.max(0, at - lead);
  let end = Math.min(text.length, at + len + radius);
  // start/end on word edges, so the excerpt doesn't open or close mid-word
  if (start > 0) {
    const sp = text.indexOf(" ", start);
    if (sp !== -1 && sp < at) start = sp + 1;
  }
  if (end < text.length) {
    const sp = text.lastIndexOf(" ", end);
    if (sp > at + len) end = sp;
  }
  return {
    before: `${start > 0 ? "…" : ""}${text.slice(start, at)}`,
    match: text.slice(at, at + len),
    after: `${text.slice(at + len, end)}${end < text.length ? "…" : ""}`,
  };
}
