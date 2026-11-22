"use client";

import "katex/dist/katex.min.css";
import { EditorContent, useEditor, type Editor, type JSONContent, type Range } from "@tiptap/react";
import { useEffect, useImperativeHandle, useRef, useState } from "react";
import { anchorOptions, quoteText, type AnchorOption, type AnchorPdf } from "@/lib/study/anchors";
import type { SlashId, SlashItem } from "@/lib/study/slash";
import { EditorBridge, buildExtensions, type MenuState, type PdfMenuState, type SlashMenuState } from "./notes-extensions";

export interface NotesHandle {
  /** Append a quote with its page anchor at the end of the notes and scroll it into view. */
  appendQuote: (text: string, page: number, y?: number) => void;
  /** Insert ↗p.N at the cursor; with `pdf`, an anchor to that PDF ("↗ Lecture 4 · p.N"). */
  insertAnchor: (page: number, pdf?: { materialId: string; title: string }) => void;
  focus: () => void;
  /** false until the Tiptap editor exists; calls before then do nothing */
  ready: boolean;
}

type MathEdit = { kind: "inline" | "block"; pos: number; latex: string; x: number; y: number };

/** An anchor was activated. `materialId` is set for an anchor to another PDF. */
export type OnAnchor = (page: number, y: number | undefined, materialId: string | undefined) => void;

type AnchorNode = { type: { name: string }; attrs: Record<string, unknown> };

function fireAnchor(onAnchor: OnAnchor, attrs: Record<string, unknown>) {
  const id = typeof attrs.materialId === "string" && attrs.materialId ? attrs.materialId : undefined;
  onAnchor(Number(attrs.page) || 1, typeof attrs.y === "number" ? attrs.y : undefined, id);
}

/**
 * The notes pane's editor (Tiptap). Not Notion: no block handles, no page tree — a
 * calm document with headings, lists, checklists, quotes, code, KaTeX math and page
 * anchors. "/" opens the command menu; "@p " drops the current page in.
 *
 * With `pdfs` (the subject notes page) there is no current page: "@" opens a menu of the
 * subject's PDFs instead, and anchors point at "PDF title · p.N".
 */
export function NotesEditor({
  ref,
  initialDoc,
  getPage,
  getPageCount,
  onChange,
  onAnchor,
  footer,
  pdfs,
  label = "Notes",
  initialSelection,
  onSelection,
  onReady,
}: {
  ref?: React.Ref<NotesHandle>;
  initialDoc: JSONContent | null;
  getPage: () => number;
  getPageCount: () => number;
  onChange: (doc: JSONContent) => void;
  onAnchor: OnAnchor;
  footer?: React.ReactNode;
  /** the subject's PDFs: turns on "@" cross-PDF anchors. Read when the editor is created. */
  pdfs?: AnchorPdf[];
  /** the editor's accessible name */
  label?: string;
  /** where the cursor goes when this editor is created (a remount keeps the student's place) */
  initialSelection?: number;
  onSelection?: (pos: number) => void;
  /** the editor exists: the handle's methods work from now on */
  onReady?: () => void;
}) {
  const [slash, setSlash] = useState<{ state: SlashMenuState; index: number } | null>(null);
  const [pdfMenu, setPdfMenu] = useState<{ state: PdfMenuState; index: number } | null>(null);
  const [math, setMath] = useState<MathEdit | null>(null);
  const cb = useRef({ onChange, onAnchor, getPage, getPageCount, pdfs, onSelection, onReady });
  useEffect(() => {
    cb.current = { onChange, onAnchor, getPage, getPageCount, pdfs, onSelection, onReady };
  });
  const [startAt] = useState(initialSelection);
  const [crossPdf] = useState(() => pdfs !== undefined);
  const editorRef = useRef<Editor | null>(null);

  const openMath = (kind: MathEdit["kind"], pos: number, latex: string) => {
    const ed = editorRef.current;
    if (!ed) return;
    const c = ed.view.coordsAtPos(pos);
    setMath({ kind, pos, latex, x: c.left, y: c.bottom + 6 });
  };

  const runSlash = (editor: Editor, range: Range, item: SlashItem) => {
    const chain = editor.chain().focus().deleteRange(range);
    const commands: Record<SlashId, () => void> = {
      h1: () => chain.setNode("heading", { level: 1 }).run(),
      h2: () => chain.setNode("heading", { level: 2 }).run(),
      h3: () => chain.setNode("heading", { level: 3 }).run(),
      bullet: () => chain.toggleBulletList().run(),
      numbered: () => chain.toggleOrderedList().run(),
      checklist: () => chain.toggleTaskList().run(),
      quote: () => chain.toggleBlockquote().run(),
      code: () => chain.toggleCodeBlock().run(),
      divider: () => chain.setHorizontalRule().run(),
      // on the subject notes page this opens the "@" menu (there is no current page)
      anchor: () => (crossPdf ? chain.insertContent("@").run() : chain.insertPageAnchor({ page: cb.current.getPage() }).run()),
      math: () => {
        chain.insertInlineMath({ latex: "x^2", pos: range.from }).run();
        openMath("inline", range.from, "x^2");
      },
      mathBlock: () => {
        chain.insertBlockMath({ latex: "E = mc^2", pos: range.from }).run();
        // find the block that just landed near where "/math" was typed
        const doc = editor.state.doc;
        let at = -1;
        doc.nodesBetween(Math.max(0, range.from - 2), Math.min(doc.content.size, range.from + 4), (node, pos) => {
          if (at === -1 && node.type.name === "blockMath") at = pos;
        });
        if (at !== -1) openMath("block", at, "E = mc^2");
      },
    };
    commands[item.id]();
  };

  const [bridge] = useState(() => new EditorBridge());
  const [extensions] = useState(() => buildExtensions(bridge, { crossPdf }));
  useEffect(() => {
    bridge.update({
      getPage: () => cb.current.getPage(),
      getPageCount: () => cb.current.getPageCount(),
      // known PDFs answer with their live title; an unknown id on the notes page is a deleted PDF
      getTitle: (id) => {
        const list = cb.current.pdfs;
        if (!list) return undefined;
        return list.find((p) => p.id === id)?.title ?? null;
      },
      anchorOptions: (query) => anchorOptions(cb.current.pdfs ?? [], query),
      openMath,
      runSlash,
      renderSlash: (state, index) => setSlash(state ? { state, index } : null),
      renderPdf: (state, index) => setPdfMenu(state ? { state, index } : null),
    });
  });

  const editor = useEditor({
    immediatelyRender: false,
    extensions,
    content: initialDoc ?? undefined,
    editorProps: {
      attributes: {
        class: "notes-prose min-h-[50vh] outline-none",
        "aria-label": label,
        role: "textbox",
        "aria-multiline": "true",
      },
      handleClickOn: (_view, _pos, node) => {
        if (node.type.name !== "pageAnchor") return false;
        fireAnchor(cb.current.onAnchor, node.attrs);
        return true;
      },
      handleKeyDown: (view, event) => {
        if (event.key !== "Enter" && event.key !== " ") return false;
        const { selection } = view.state;
        const node = "node" in selection ? (selection as { node?: AnchorNode }).node : undefined;
        if (node?.type.name !== "pageAnchor") return false;
        fireAnchor(cb.current.onAnchor, node.attrs);
        return true;
      },
    },
    onCreate: ({ editor: ed }) => {
      // put the cursor back where it was before a remount (split ⇄ drawer), without focusing
      if (startAt === undefined) return;
      const pos = Math.min(Math.max(1, startAt), ed.state.doc.content.size);
      ed.commands.setTextSelection(pos);
    },
    onUpdate: ({ editor: ed }) => cb.current.onChange(ed.getJSON()),
    onSelectionUpdate: ({ editor: ed }) => cb.current.onSelection?.(ed.state.selection.head),
  });

  useEffect(() => {
    editorRef.current = editor;
    if (editor) cb.current.onReady?.();
  }, [editor]);

  useImperativeHandle(
    ref,
    () => ({
      appendQuote(text, page, y) {
        if (!editor) return;
        const end = editor.state.doc.content.size;
        editor
          .chain()
          .insertContentAt(end, [
            {
              type: "blockquote",
              content: [
                {
                  type: "paragraph",
                  content: [
                    { type: "text", text: `“${quoteText(text)}” ` },
                    { type: "pageAnchor", attrs: { page, y: y ?? null } },
                  ],
                },
              ],
            },
            { type: "paragraph" },
          ])
          .focus("end")
          .scrollIntoView()
          .run();
      },
      insertAnchor(page, pdf) {
        editor?.chain().focus().insertPageAnchor({ page, materialId: pdf?.materialId, title: pdf?.title }).run();
      },
      focus() {
        editor?.chain().focus().scrollIntoView().run();
      },
      ready: !!editor,
    }),
    [editor],
  );

  // keyboard activation for anchors when they have DOM focus (Tab into one)
  const onKeyDownCapture = (e: React.KeyboardEvent) => {
    const el = (e.target as HTMLElement).closest<HTMLElement>("[data-page-anchor]");
    if (!el || (e.key !== "Enter" && e.key !== " ")) return;
    e.preventDefault();
    const y = el.getAttribute("data-y");
    cb.current.onAnchor(Number(el.dataset.pageAnchor), y === null ? undefined : Number(y), el.dataset.materialId || undefined);
  };

  return (
    <div className="relative" onKeyDownCapture={onKeyDownCapture}>
      <EditorContent editor={editor} />
      {footer}

      {slash && (
        <SuggestMenu
          menu={slash}
          label="Insert"
          onHover={bridge.slash.hover}
          row={(item) => (
            <>
              <span>{item.title}</span>
              <span className="truncate text-xs text-text-faint">{item.hint}</span>
            </>
          )}
        />
      )}
      {pdfMenu && (
        <SuggestMenu
          menu={pdfMenu}
          label="Link a PDF page"
          wide
          onHover={bridge.pdf.hover}
          footer="Narrow it down: “@lec p12” is page 12 of a PDF named Lecture…"
          row={(o) => <PdfRow option={o} />}
        />
      )}

      {math && editor && (
        <MathPopover
          edit={math}
          onCancel={() => {
            setMath(null);
            editor.commands.focus();
          }}
          onSave={(latex) => {
            if (math.kind === "inline") editor.chain().updateInlineMath({ latex, pos: math.pos }).focus().run();
            else editor.chain().updateBlockMath({ latex, pos: math.pos }).focus().run();
            setMath(null);
          }}
          onDelete={() => {
            if (math.kind === "inline") editor.chain().deleteInlineMath({ pos: math.pos }).focus().run();
            else editor.chain().deleteBlockMath({ pos: math.pos }).focus().run();
            setMath(null);
          }}
        />
      )}
    </div>
  );
}

/** The "/" and "@" menus: fixed under the caret, keyboard-driven by the bridge, mouse-hoverable. */
function SuggestMenu<T extends { id?: string; materialId?: string }>({
  menu,
  label,
  row,
  onHover,
  footer,
  wide,
}: {
  menu: { state: MenuState<T>; index: number };
  label: string;
  row: (item: T) => React.ReactNode;
  onHover: (i: number) => void;
  footer?: string;
  wide?: boolean;
}) {
  const { state, index } = menu;
  if (!state.rect || state.items.length === 0) return null;
  const width = wide ? 320 : 256;
  return (
    <div
      role="listbox"
      aria-label={label}
      data-state="open" /* surface-pop: grows out of the caret like every other popover */
      className="surface-pop fixed z-40 flex max-h-80 flex-col rounded-card border border-border-strong bg-surface-3 shadow-elev-3"
      style={{ left: Math.max(8, Math.min(state.rect.left, window.innerWidth - width - 8)), top: state.rect.bottom + 6, width, transformOrigin: "0 0" }}
      onPointerDown={(e) => e.preventDefault()}
    >
      <div className="overflow-y-auto p-1.5">
        {state.items.map((item, i) => (
          <button
            key={item.id ?? item.materialId ?? i}
            type="button"
            role="option"
            aria-selected={i === index}
            onClick={() => state.command(item)}
            onPointerMove={() => i !== index && onHover(i)}
            className={`flex w-full items-baseline justify-between gap-3 rounded-chip px-3 py-2 text-left text-sm ${
              i === index ? "bg-surface-2 text-text" : "text-text-muted"
            }`}
          >
            {row(item)}
          </button>
        ))}
      </div>
      {footer && <p className="border-t border-border px-3 py-2 text-xs text-text-faint">{footer}</p>}
    </div>
  );
}

function PdfRow({ option }: { option: AnchorOption }) {
  return (
    <>
      <span className="min-w-0 truncate">{option.title}</span>
      <span className="tabular shrink-0 font-mono text-xs text-text-faint">
        p.{option.page}
        <span className="opacity-70"> / {option.pageCount}</span>
      </span>
    </>
  );
}

function MathPopover({
  edit,
  onSave,
  onCancel,
  onDelete,
}: {
  edit: MathEdit;
  onSave: (latex: string) => void;
  onCancel: () => void;
  onDelete: () => void;
}) {
  const [value, setValue] = useState(edit.latex);
  return (
    <div
      className="fixed z-40 flex w-80 flex-col gap-2 rounded-card border border-border-strong bg-surface-3 p-3 shadow-elev-3"
      style={{ left: Math.min(edit.x, window.innerWidth - 336), top: edit.y }}
    >
      <label className="font-mono text-xs uppercase tracking-widest text-text-faint" htmlFor="math-latex">
        LaTeX
      </label>
      <textarea
        id="math-latex"
        autoFocus
        rows={2}
        value={value}
        onFocus={(e) => e.currentTarget.select()} // typing replaces the starter formula
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            onSave(value.trim() || edit.latex);
          }
          if (e.key === "Escape") onCancel();
        }}
        className="resize-none rounded-chip border border-border bg-surface-1 px-2 py-1.5 font-mono text-sm outline-none focus:border-accent"
      />
      <div className="flex items-center justify-between text-xs">
        <button type="button" onClick={onDelete} className="rounded-pill px-2 py-1 text-text-faint hover:text-text">
          Remove
        </button>
        <span className="flex gap-2">
          <button type="button" onClick={onCancel} className="rounded-pill px-3 py-1 text-text-muted hover:bg-surface-2">
            Cancel
          </button>
          <button type="button" onClick={() => onSave(value.trim() || edit.latex)} className="rounded-pill bg-accent px-3 py-1 text-accent-fg">
            Save
          </button>
        </span>
      </div>
    </div>
  );
}
