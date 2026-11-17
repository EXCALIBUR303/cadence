"use client";

import * as Dropdown from "@radix-ui/react-dropdown-menu";
import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { motion } from "motion/react";
import Link from "next/link";
import { ViewTransition, useEffect, useRef, useState } from "react";
import type { Material } from "@/lib/db/types";
import { studyHref } from "@/lib/routes";
import { useStudyReturn } from "@/lib/study/return";
import { REVISION_LABEL, nextRevisionState } from "@/lib/subjects/stats";
import { springs } from "@/lib/motion";
import { useMotionAllowed } from "@/lib/use-motion-allowed";
import { useThumbnail } from "./use-thumbnail";
import { EditableText } from "./editable-text";

const STATE_STYLE: Record<Material["revisionState"], { dot: string; text: string }> = {
  none: { dot: "var(--border-strong)", text: "var(--text-muted)" },
  in_progress: { dot: "var(--urgency-near)", text: "var(--text)" },
  revised: { dot: "var(--subject-5)", text: "var(--text)" },
};

/** Page-1 preview that sharpens in (blur → clear) when it arrives; skeleton while loading. */
function Thumb({ material, subjectColor }: { material: Material; subjectColor: string }) {
  const url = useThumbnail(material.id, material.updatedAt);
  const [loaded, setLoaded] = useState(false);
  const allowed = useMotionAllowed(); // reduced motion: a plain fade, no blur-to-sharp
  return (
    <div className="relative aspect-[3/4] w-full overflow-hidden rounded-chip bg-surface-2" style={{ borderTop: `3px solid ${subjectColor}` }}>
      {url === undefined && <div className="skeleton absolute inset-0 rounded-none" />}
      {url === null && (
        <div className="absolute inset-0 grid place-items-center text-xs text-text-faint">
          <span className="rounded-pill border border-dashed border-border-strong px-2 py-1">PDF</span>
        </div>
      )}
      {url && (
        // eslint-disable-next-line @next/next/no-img-element -- local blob URL, not an optimisable remote image
        <img
          src={url}
          alt=""
          draggable={false}
          onLoad={() => setLoaded(true)}
          className="absolute inset-0 size-full bg-white object-cover object-top transition-[opacity,filter] duration-500"
          style={{ opacity: loaded ? 1 : 0, filter: loaded || !allowed ? "blur(0)" : "blur(8px)" }}
        />
      )}
    </div>
  );
}

export interface MaterialCardActions {
  onRename: (id: string, title: string) => void;
  onCycleRevision: (id: string, next: Material["revisionState"]) => void;
  onDelete: (id: string) => void;
}

/** The visual card, used both in the list and in the drag overlay. */
export function MaterialCardView({
  material,
  subjectColor,
  actions,
  fresh = false,
  dragging = false,
}: {
  material: Material;
  subjectColor: string;
  actions?: MaterialCardActions;
  /** just uploaded: a gentle pulse until the student sorts it */
  fresh?: boolean;
  dragging?: boolean;
}) {
  const [confirmDelete, setConfirmDelete] = useState(false);
  const st = STATE_STYLE[material.revisionState];
  const allowed = useMotionAllowed();
  const read = material.lastPage > 1 && material.pageCount > 0;

  // Leaving Study Mode lands back on this card (focus + into view).
  const linkRef = useRef<HTMLAnchorElement>(null);
  const returnTo = useStudyReturn((s) => s.materialId);
  useEffect(() => {
    if (!actions || returnTo !== material.id || !linkRef.current) return;
    linkRef.current.focus({ preventScroll: true });
    linkRef.current.scrollIntoView({ block: "nearest" });
    useStudyReturn.getState().set(null);
  }, [actions, returnTo, material.id]);

  return (
    <div
      className={`group relative flex h-full flex-col gap-3 border bg-surface-1 p-3 transition-colors ${
        dragging ? "border-accent shadow-elev-3" : "border-border hover:bg-surface-2"
      }`}
      style={{ borderRadius: 12 }}
    >
      {fresh && (
        <motion.span
          aria-hidden
          className="pointer-events-none absolute inset-0 border-2 border-accent"
          style={{ borderRadius: 12 }}
          // calm under reduced motion: a steady outline instead of a pulse
          animate={{ opacity: allowed ? [0.2, 0.9, 0.2] : 0.7 }}
          transition={allowed ? { duration: 1.6, repeat: 2, ease: "easeInOut" } : { duration: 0.15 }}
        />
      )}

      {/* Same name as the Study Mode container: opening a PDF grows this thumbnail to full screen. */}
      <ViewTransition name={actions ? `material-${material.id}` : undefined} share="morph" default="none">
        <Link
          ref={linkRef}
          href={studyHref(material.subjectId, material.id)}
          draggable={false}
          className="block rounded-chip"
          aria-label={`Open ${material.title}`}
        >
          <Thumb material={material} subjectColor={subjectColor} />
        </Link>
      </ViewTransition>

      <div className="flex min-w-0 flex-1 flex-col gap-1">
        {actions ? (
          <EditableText
            value={material.title}
            label="Material title"
            onSave={(t) => actions.onRename(material.id, t)}
            className="text-sm font-medium"
            maxLength={120}
            clamp
          />
        ) : (
          <span className="truncate text-sm font-medium">{material.title}</span>
        )}
        <p className="tabular text-xs text-text-muted">
          {material.pageCount > 0 ? `${material.pageCount} pages` : "PDF"}
          {read ? ` · read to p.${material.lastPage}` : ""}
        </p>
      </div>

      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => actions?.onCycleRevision(material.id, nextRevisionState(material.revisionState))}
          disabled={!actions}
          aria-label={`Revision: ${REVISION_LABEL[material.revisionState]}. Click to change`}
          className="inline-flex items-center gap-2 rounded-pill border border-border px-2.5 py-1 text-xs transition-colors hover:bg-surface-3"
          style={{ color: st.text }}
        >
          <span className="size-2 rounded-pill" style={{ background: st.dot }} aria-hidden />
          {REVISION_LABEL[material.revisionState]}
        </button>

        {actions && (
          <Dropdown.Root onOpenChange={(o) => !o && setConfirmDelete(false)}>
            <Dropdown.Trigger
              aria-label={`More for ${material.title}`}
              className="grid size-7 place-items-center rounded-pill text-text-faint transition-colors hover:bg-surface-3 hover:text-text"
            >
              <span aria-hidden>⋯</span>
            </Dropdown.Trigger>
            <Dropdown.Portal>
              <Dropdown.Content
                align="end"
                sideOffset={6}
                className="z-50 min-w-44 rounded-card border border-border-strong bg-surface-3 p-1.5 shadow-elev-3"
              >
                {confirmDelete ? (
                  <>
                    <p className="px-3 py-2 text-xs text-text-muted">Delete this PDF and its notes?</p>
                    <Dropdown.Item
                      onSelect={() => actions.onDelete(material.id)}
                      className="cursor-pointer rounded-chip px-3 py-2 text-sm outline-none data-[highlighted]:bg-surface-2"
                      style={{ color: "var(--danger)" }}
                    >
                      Delete permanently
                    </Dropdown.Item>
                    <Dropdown.Item
                      onSelect={(e) => {
                        e.preventDefault();
                        setConfirmDelete(false);
                      }}
                      className="cursor-pointer rounded-chip px-3 py-2 text-sm text-text-muted outline-none data-[highlighted]:bg-surface-2"
                    >
                      Keep it
                    </Dropdown.Item>
                  </>
                ) : (
                  <Dropdown.Item
                    onSelect={(e) => {
                      e.preventDefault(); // keep the menu open for the confirm step
                      setConfirmDelete(true);
                    }}
                    className="cursor-pointer rounded-chip px-3 py-2 text-sm outline-none data-[highlighted]:bg-surface-2"
                    style={{ color: "var(--danger)" }}
                  >
                    Delete…
                  </Dropdown.Item>
                )}
              </Dropdown.Content>
            </Dropdown.Portal>
          </Dropdown.Root>
        )}
      </div>
    </div>
  );
}

/** Sortable wrapper: whole card drags with the pointer; the grip is the keyboard/touch handle. */
export function SortableMaterialCard({
  material,
  subjectColor,
  actions,
  fresh,
}: {
  material: Material;
  subjectColor: string;
  actions: MaterialCardActions;
  fresh: boolean;
}) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({
    id: material.id,
    data: { type: "item" },
  });
  const { onPointerDown, ...keyboardOnly } = (listeners ?? {}) as Record<string, (e: never) => void>;

  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition, opacity: isDragging ? 0.35 : 1, touchAction: "manipulation" }}
      onPointerDown={onPointerDown as never}
      className="group relative"
    >
      <motion.div layout="position" transition={springs.smooth} className="h-full">
        <MaterialCardView material={material} subjectColor={subjectColor} actions={actions} fresh={fresh} />
      </motion.div>
      <button
        type="button"
        ref={setActivatorNodeRef}
        {...attributes}
        {...(keyboardOnly as object)}
        aria-label={`Move ${material.title}. Press space to pick up, arrow keys to move, space to drop`}
        className="absolute right-4 top-4 grid size-7 place-items-center rounded-pill bg-bg/80 text-text-muted opacity-0 backdrop-blur-sm transition-opacity focus-visible:opacity-100 group-hover:opacity-100 [@media(hover:none)]:opacity-100"
        style={{ cursor: "grab" }}
      >
        <span aria-hidden>⠿</span>
      </button>
    </div>
  );
}
