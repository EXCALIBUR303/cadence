import { Extension, InputRule, Node, mergeAttributes, type Editor, type Range } from "@tiptap/core";
import { Mathematics } from "@tiptap/extension-mathematics";
import { TaskItem, TaskList } from "@tiptap/extension-list";
import { Placeholder } from "@tiptap/extensions";
import StarterKit from "@tiptap/starter-kit";
import Suggestion, { type SuggestionProps } from "@tiptap/suggestion";
import { ANCHOR_TRIGGER, anchorLabel, resolveAnchorTrigger } from "@/lib/study/anchors";
import { filterSlash, type SlashItem } from "@/lib/study/slash";

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    pageAnchor: {
      insertPageAnchor: (attrs: { page: number; y?: number | null }) => ReturnType;
    };
  }
}

export interface PageAnchorOptions {
  getPage: () => number;
  getPageCount: () => number;
}

/**
 * ↗p.37 — an inline, atomic chip that points at a PDF page (optionally a y offset in
 * points, for anchors made from highlights). Clicks are handled by the editor host.
 */
export const PageAnchor = Node.create<PageAnchorOptions>({
  name: "pageAnchor",
  group: "inline",
  inline: true,
  atom: true,
  selectable: true,
  draggable: false,

  addOptions() {
    return { getPage: () => 1, getPageCount: () => 0 };
  },

  addAttributes() {
    return {
      page: {
        default: 1,
        parseHTML: (el) => Number(el.getAttribute("data-page-anchor")) || 1,
        renderHTML: (attrs) => ({ "data-page-anchor": attrs.page }),
      },
      y: {
        default: null,
        parseHTML: (el) => {
          const v = el.getAttribute("data-y");
          return v === null ? null : Number(v);
        },
        renderHTML: (attrs) => (attrs.y === null || attrs.y === undefined ? {} : { "data-y": attrs.y }),
      },
    };
  },

  parseHTML() {
    return [{ tag: "span[data-page-anchor]" }];
  },

  renderHTML({ node, HTMLAttributes }) {
    return [
      "span",
      mergeAttributes(HTMLAttributes, {
        class: "page-anchor",
        role: "link",
        tabindex: "0",
        "aria-label": `Go to page ${node.attrs.page}`,
        title: `Go to page ${node.attrs.page}`,
      }),
      anchorLabel(node.attrs.page),
    ];
  },

  renderText({ node }) {
    return anchorLabel(node.attrs.page);
  },

  addCommands() {
    return {
      insertPageAnchor:
        (attrs) =>
        ({ chain }) =>
          chain()
            .insertContent([
              { type: this.name, attrs: { page: attrs.page, y: attrs.y ?? null } },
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

export interface SlashMenuState {
  items: SlashItem[];
  rect: DOMRect | null;
  command: (item: SlashItem) => void;
}

export interface SlashOptions {
  onState: (state: SlashMenuState | null) => void;
  onKeyDown: (event: KeyboardEvent) => boolean;
  run: (editor: Editor, range: Range, item: SlashItem) => void;
}

/** "/" opens the command menu; the host renders it from `onState` (no tippy, no portals). */
export const SlashCommand = Extension.create<SlashOptions>({
  name: "slashCommand",
  addOptions() {
    return { onState: () => {}, onKeyDown: () => false, run: () => {} };
  },
  addProseMirrorPlugins() {
    const options = this.options;
    const toState = (p: SuggestionProps<SlashItem, SlashItem>): SlashMenuState => ({
      items: p.items,
      rect: p.clientRect?.() ?? null,
      command: (item) => p.command(item),
    });
    return [
      Suggestion<SlashItem, SlashItem>({
        editor: this.editor,
        char: "/",
        allowSpaces: false,
        items: ({ query }) => filterSlash(query),
        command: ({ editor, range, props }) => options.run(editor, range, props),
        render: () => ({
          onStart: (p) => options.onState(toState(p)),
          onUpdate: (p) => options.onState(toState(p)),
          onKeyDown: ({ event }) => options.onKeyDown(event),
          onExit: () => options.onState(null),
        }),
      }),
    ];
  },
});

/* ------------------------------------------------------------------ wiring */

export interface EditorBridgeHandlers {
  getPage: () => number;
  getPageCount: () => number;
  openMath: (kind: "inline" | "block", pos: number, latex: string) => void;
  runSlash: (editor: Editor, range: Range, item: SlashItem) => void;
  /** re-render the slash menu */
  renderSlash: (state: SlashMenuState | null, index: number) => void;
}

/**
 * The extensions are built once, but their callbacks must always reach the latest
 * component closures. The bridge is that indirection (the component calls `update`
 * from an effect), and it owns the slash menu's keyboard state.
 */
export class EditorBridge {
  private h: EditorBridgeHandlers = {
    getPage: () => 1,
    getPageCount: () => 0,
    openMath: () => {},
    runSlash: () => {},
    renderSlash: () => {},
  };
  private slash: { state: SlashMenuState | null; index: number } = { state: null, index: 0 };

  update(handlers: EditorBridgeHandlers) {
    this.h = handlers;
  }
  getPage = () => this.h.getPage();
  getPageCount = () => this.h.getPageCount();
  openMath = (kind: "inline" | "block", pos: number, latex: string) => this.h.openMath(kind, pos, latex);
  runSlash = (editor: Editor, range: Range, item: SlashItem) => this.h.runSlash(editor, range, item);

  setSlash = (state: SlashMenuState | null) => {
    this.slash = { state, index: 0 };
    this.h.renderSlash(state, 0);
  };
  hoverSlash = (index: number) => {
    this.slash.index = index;
    this.h.renderSlash(this.slash.state, index);
  };
  closeSlash = () => this.setSlash(null);
  slashKey = (event: KeyboardEvent): boolean => {
    const { state, index } = this.slash;
    if (!state || state.items.length === 0) return false;
    const n = state.items.length;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      this.hoverSlash((index + (event.key === "ArrowDown" ? 1 : n - 1)) % n);
      return true;
    }
    if (event.key === "Enter" || event.key === "Tab") {
      state.command(state.items[index]);
      return true;
    }
    if (event.key === "Escape") {
      this.closeSlash();
      return true;
    }
    return false;
  };
}

/** Everything the notes editor loads. Called once per editor. */
export function buildExtensions(bridge: EditorBridge) {
  return [
    StarterKit.configure({
      heading: { levels: [1, 2, 3] },
      link: { openOnClick: false, autolink: true },
    }),
    TaskList,
    TaskItem.configure({ nested: true }),
    Placeholder.configure({
      placeholder: ({ node }) =>
        node.type.name === "heading" ? "Heading" : "Write, or press / for commands. @p links the page you’re on.",
    }),
    Mathematics.configure({
      katexOptions: { throwOnError: false },
      inlineOptions: { onClick: (node, pos) => bridge.openMath("inline", pos, node.attrs.latex as string) },
      blockOptions: { onClick: (node, pos) => bridge.openMath("block", pos, node.attrs.latex as string) },
    }),
    PageAnchor.configure({ getPage: bridge.getPage, getPageCount: bridge.getPageCount }),
    SlashCommand.configure({ run: bridge.runSlash, onState: bridge.setSlash, onKeyDown: bridge.slashKey }),
  ];
}
