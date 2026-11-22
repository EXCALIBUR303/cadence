import { Extension, InputRule, Node, mergeAttributes, type Editor, type Range } from "@tiptap/core";
import { Mathematics } from "@tiptap/extension-mathematics";
import { TaskItem, TaskList } from "@tiptap/extension-list";
import { Placeholder } from "@tiptap/extensions";
import { PluginKey } from "@tiptap/pm/state";
import StarterKit from "@tiptap/starter-kit";
import Suggestion, { type SuggestionProps } from "@tiptap/suggestion";
import { ANCHOR_TRIGGER, anchorView, resolveAnchorTrigger, type AnchorOption } from "@/lib/study/anchors";
import { filterSlash, type SlashItem } from "@/lib/study/slash";

export interface PageAnchorInsert {
  page: number;
  y?: number | null;
  /** another PDF (cross-PDF anchor, stage 5); omitted for "this PDF" */
  materialId?: string | null;
  /** the PDF's title when the anchor was made: shown if the live title isn't known */
  title?: string | null;
}

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    pageAnchor: {
      insertPageAnchor: (attrs: PageAnchorInsert) => ReturnType;
    };
  }
}

export interface PageAnchorOptions {
  getPage: () => number;
  getPageCount: () => number;
  /** a PDF's current title; `null` once it is gone, `undefined` if unknown */
  getTitle: (materialId: string) => string | null | undefined;
}

const nullableAttr = (name: string, data: string, parse: (v: string) => unknown = (v) => v) => ({
  [name]: {
    default: null,
    parseHTML: (el: HTMLElement) => {
      const v = el.getAttribute(data);
      return v === null ? null : parse(v);
    },
    renderHTML: (attrs: Record<string, unknown>) => (attrs[name] === null || attrs[name] === undefined ? {} : { [data]: attrs[name] }),
  },
});

/**
 * ↗p.37 — an inline, atomic chip that points at a PDF page (optionally a y offset in
 * points, for anchors made from highlights). With a `materialId` it points at another PDF:
 * "↗ Lecture 4 · p.37". Clicks are handled by the editor host.
 */
export const PageAnchor = Node.create<PageAnchorOptions>({
  name: "pageAnchor",
  group: "inline",
  inline: true,
  atom: true,
  selectable: true,
  draggable: false,

  addOptions() {
    return { getPage: () => 1, getPageCount: () => 0, getTitle: () => undefined };
  },

  addAttributes() {
    return {
      page: {
        default: 1,
        parseHTML: (el) => Number(el.getAttribute("data-page-anchor")) || 1,
        renderHTML: (attrs) => ({ "data-page-anchor": attrs.page }),
      },
      ...nullableAttr("y", "data-y", Number),
      ...nullableAttr("materialId", "data-material-id"),
      ...nullableAttr("title", "data-title"),
    };
  },

  parseHTML() {
    return [{ tag: "span[data-page-anchor]" }];
  },

  renderHTML({ node, HTMLAttributes }) {
    const id = node.attrs.materialId as string | null;
    const view = anchorView(node.attrs, id ? this.options.getTitle(id) : undefined);
    return [
      "span",
      mergeAttributes(HTMLAttributes, {
        class: view.missing ? "page-anchor is-missing" : id ? "page-anchor is-pdf" : "page-anchor",
        role: "link",
        tabindex: "0",
        "aria-label": view.ariaLabel,
        ...(view.missing ? { "aria-disabled": "true" } : {}),
        title: view.ariaLabel,
      }),
      // a PDF anchor in two parts, so a long title can be cut without losing the page
      ...(id ? [["span", { class: "page-anchor-title" }, view.label.slice(0, view.label.lastIndexOf(" · "))], ["span", { class: "page-anchor-page" }, view.label.slice(view.label.lastIndexOf(" · "))]] : [view.label]),
    ];
  },

  renderText({ node }) {
    return anchorView(node.attrs).label;
  },

  addCommands() {
    return {
      insertPageAnchor:
        (attrs) =>
        ({ chain }) =>
          chain()
            .insertContent([
              { type: this.name, attrs: { page: attrs.page, y: attrs.y ?? null, materialId: attrs.materialId ?? null, title: attrs.title ?? null } },
              { type: "text", text: " " },
            ])
            .run(),
    };
  },

  addInputRules() {
    return [
      new InputRule({
        find: ANCHOR_TRIGGER,
        handler: ({ state, range, match }) => {
          const page = resolveAnchorTrigger(match, this.options.getPage(), this.options.getPageCount());
          if (page === null) return null;
          // keep the whitespace the trigger was preceded by
          const full = match[0];
          const lead = full.length - full.trimStart().length;
          const from = range.from + lead;
          state.tr.replaceWith(from, range.to, [this.type.create({ page, y: null }), state.schema.text(" ")]);
        },
      }),
    ];
  },
});

/** What a suggestion menu ("/" or "@") shows; the host renders it (no tippy, no portals). */
export interface MenuState<T> {
  items: T[];
  rect: DOMRect | null;
  command: (item: T) => void;
}
export type SlashMenuState = MenuState<SlashItem>;
export type PdfMenuState = MenuState<AnchorOption>;

interface SuggestOptions<T> {
  onState: (state: MenuState<T> | null) => void;
  onKeyDown: (event: KeyboardEvent) => boolean;
}

function menuState<T>(p: SuggestionProps<T, T>): MenuState<T> {
  return { items: p.items, rect: p.clientRect?.() ?? null, command: (item) => p.command(item) };
}

export interface SlashOptions extends SuggestOptions<SlashItem> {
  run: (editor: Editor, range: Range, item: SlashItem) => void;
  crossPdf: boolean;
}

/** "/" opens the command menu. */
export const SlashCommand = Extension.create<SlashOptions>({
  name: "slashCommand",
  addOptions() {
    return { onState: () => {}, onKeyDown: () => false, run: () => {}, crossPdf: false };
  },
  addProseMirrorPlugins() {
    const options = this.options;
    return [
      Suggestion<SlashItem, SlashItem>({
        editor: this.editor,
        char: "/",
        allowSpaces: false,
        items: ({ query }) => filterSlash(query, { crossPdf: options.crossPdf }),
        command: ({ editor, range, props }) => options.run(editor, range, props),
        render: () => ({
          onStart: (p) => options.onState(menuState(p)),
          onUpdate: (p) => options.onState(menuState(p)),
          onKeyDown: ({ event }) => options.onKeyDown(event),
          onExit: () => options.onState(null),
        }),
      }),
    ];
  },
});

export interface PdfMentionOptions extends SuggestOptions<AnchorOption> {
  options: (query: string) => AnchorOption[];
}

/**
 * "@" on the subject notes page: pick one of the subject's PDFs ("@lec p12" narrows to
 * Lecture… and page 12) and a cross-PDF anchor replaces what was typed.
 */
export const PdfMention = Extension.create<PdfMentionOptions>({
  name: "pdfMention",
  addOptions() {
    return { onState: () => {}, onKeyDown: () => false, options: () => [] };
  },
  addProseMirrorPlugins() {
    const o = this.options;
    return [
      Suggestion<AnchorOption, AnchorOption>({
        editor: this.editor,
        pluginKey: new PluginKey("pdfMention"),
        char: "@",
        allowSpaces: true,
        items: ({ query }) => o.options(query),
        command: ({ editor, range, props }) =>
          editor
            .chain()
            .focus()
            .deleteRange(range)
            .insertPageAnchor({ page: props.page, materialId: props.materialId, title: props.title })
            .run(),
        render: () => ({
          onStart: (p) => o.onState(menuState(p)),
          onUpdate: (p) => o.onState(menuState(p)),
          onKeyDown: ({ event }) => o.onKeyDown(event),
          onExit: () => o.onState(null),
        }),
      }),
    ];
  },
});

/* ------------------------------------------------------------------ wiring */

export interface EditorBridgeHandlers {
  getPage: () => number;
  getPageCount: () => number;
  getTitle: (materialId: string) => string | null | undefined;
  anchorOptions: (query: string) => AnchorOption[];
  openMath: (kind: "inline" | "block", pos: number, latex: string) => void;
  runSlash: (editor: Editor, range: Range, item: SlashItem) => void;
  /** re-render the "/" menu */
  renderSlash: (state: SlashMenuState | null, index: number) => void;
  /** re-render the "@" menu */
  renderPdf: (state: PdfMenuState | null, index: number) => void;
}

/** Keyboard state of one suggestion menu: arrows move, Enter/Tab pick, Esc closes. */
class MenuKeys<T> {
  state: MenuState<T> | null = null;
  index = 0;
  constructor(private render: (state: MenuState<T> | null, index: number) => void) {}
  set = (state: MenuState<T> | null) => {
    // keep the highlighted row while the list is the same length (typing narrows from the top)
    this.index = state && this.state && state.items.length === this.state.items.length ? this.index : 0;
    this.state = state;
    this.render(state, this.index);
  };
  hover = (index: number) => {
    this.index = index;
    this.render(this.state, index);
  };
  key = (event: KeyboardEvent): boolean => {
    const { state, index } = this;
    if (!state || state.items.length === 0) return false;
    const n = state.items.length;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      this.hover((index + (event.key === "ArrowDown" ? 1 : n - 1)) % n);
      return true;
    }
    if (event.key === "Enter" || event.key === "Tab") {
      state.command(state.items[Math.min(index, n - 1)]);
      return true;
    }
    if (event.key === "Escape") {
      this.set(null);
      return true;
    }
    return false;
  };
}

/**
 * The extensions are built once, but their callbacks must always reach the latest
 * component closures. The bridge is that indirection (the component calls `update`
 * from an effect), and it owns the menus' keyboard state.
 */
export class EditorBridge {
  private h: EditorBridgeHandlers = {
    getPage: () => 1,
    getPageCount: () => 0,
    getTitle: () => undefined,
    anchorOptions: () => [],
    openMath: () => {},
    runSlash: () => {},
    renderSlash: () => {},
    renderPdf: () => {},
  };
  readonly slash = new MenuKeys<SlashItem>((s, i) => this.h.renderSlash(s, i));
  readonly pdf = new MenuKeys<AnchorOption>((s, i) => this.h.renderPdf(s, i));

  update(handlers: EditorBridgeHandlers) {
    this.h = handlers;
  }
  getPage = () => this.h.getPage();
  getPageCount = () => this.h.getPageCount();
  getTitle = (materialId: string) => this.h.getTitle(materialId);
  anchorOptions = (query: string) => this.h.anchorOptions(query);
  openMath = (kind: "inline" | "block", pos: number, latex: string) => this.h.openMath(kind, pos, latex);
  runSlash = (editor: Editor, range: Range, item: SlashItem) => this.h.runSlash(editor, range, item);
}

/**
 * Everything the notes editor loads. Called once per editor. `crossPdf` is the subject
 * notes page: "@" links a page of any PDF in the subject (there is no "current page").
 */
export function buildExtensions(bridge: EditorBridge, opts: { crossPdf?: boolean } = {}) {
  const crossPdf = !!opts.crossPdf;
  return [
    StarterKit.configure({
      heading: { levels: [1, 2, 3] },
      link: { openOnClick: false, autolink: true },
    }),
    TaskList,
    TaskItem.configure({ nested: true }),
    Placeholder.configure({
      placeholder: ({ node }) =>
        node.type.name === "heading"
          ? "Heading"
          : crossPdf
            ? "Write, or press / for commands. @ links a page of any PDF in this subject."
            : "Write, or press / for commands. @p links the page you’re on.",
    }),
    Mathematics.configure({
      katexOptions: { throwOnError: false },
      inlineOptions: { onClick: (node, pos) => bridge.openMath("inline", pos, node.attrs.latex as string) },
      blockOptions: { onClick: (node, pos) => bridge.openMath("block", pos, node.attrs.latex as string) },
    }),
    PageAnchor.configure({ getPage: bridge.getPage, getPageCount: bridge.getPageCount, getTitle: bridge.getTitle }),
    SlashCommand.configure({ run: bridge.runSlash, onState: bridge.slash.set, onKeyDown: bridge.slash.key, crossPdf }),
    ...(crossPdf ? [PdfMention.configure({ options: bridge.anchorOptions, onState: bridge.pdf.set, onKeyDown: bridge.pdf.key })] : []),
  ];
}
