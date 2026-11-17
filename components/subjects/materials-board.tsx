"use client";

import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  getFirstCollision,
  pointerWithin,
  rectIntersection,
  useSensor,
  useSensors,
  type CollisionDetection,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
  type UniqueIdentifier,
} from "@dnd-kit/core";
import { SortableContext, sortableKeyboardCoordinates, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useMemo, useRef, useState } from "react";
import { makeSamplePdf } from "@/lib/dev/sample-pdf";
import type { Material, MaterialGroup, Subject } from "@/lib/db/types";
import {
  UNSORTED,
  buildBoard,
  moveGroup,
  moveItemAcross,
  sameBoard,
  settleWithin,
  toLayout,
  type Board,
} from "@/lib/materials/board";
import { getRepositories } from "@/lib/repositories";
import { useTransition } from "@/lib/use-transition";
import { MaterialCardView, type MaterialCardActions } from "./material-card";
import { SortableUnitSection, UnitSection } from "./unit-section";
import { useUploads } from "./use-uploads";

/** "group:abc" (sortable unit) and "abc" (its drop area) both mean unit abc. */
const norm = (id: UniqueIdentifier) => String(id).replace(/^group:/, "");

type Active = { id: string; type: "item" | "group" } | null;
type Draft = { board: Board; base: Board } | null;

export function MaterialsBoard({ subject, groups, materials }: { subject: Subject; groups: MaterialGroup[]; materials: Material[] }) {
  const repos = getRepositories;
  const spring = useTransition("smooth");
  const color = `var(--${subject.color})`;

  const base = useMemo(() => buildBoard(groups, materials), [groups, materials]);
  // While dragging (and until fresh data arrives after a drop) show the draft layout.
  const [draft, setDraft] = useState<Draft>(null);
  const board = draft && draft.base === base ? draft.board : base;
  const [active, setActive] = useState<Active>(null);
  const [newUnit, setNewUnit] = useState("");

  const byId = useMemo(() => new Map(materials.map((m) => [m.id, m])), [materials]);
  const groupById = useMemo(() => new Map(groups.map((g) => [g.id, g])), [groups]);
  const { pending, messages, fresh, upload, dismiss } = useUploads(subject.id);
  const fileInput = useRef<HTMLInputElement>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  /* ---- collision: units only collide with units; materials prefer what the pointer is over */
  const collision: CollisionDetection = (args) => {
    if (active?.type === "group") {
      return closestCenter({
        ...args,
        droppableContainers: args.droppableContainers.filter((c) => String(c.id).startsWith("group:")),
      });
    }
    const hits = pointerWithin(args);
    const intersections = hits.length > 0 ? hits : rectIntersection(args);
    let overId = getFirstCollision(intersections, "id");
    if (overId != null) {
      const key = norm(overId);
      if (key in board.items && board.items[key].length > 0) {
        // over a unit with cards: aim at the closest card inside it
        const inside = args.droppableContainers.filter((c) => board.items[key].includes(String(c.id)));
        overId = closestCenter({ ...args, droppableContainers: inside })[0]?.id ?? overId;
      }
      return [{ id: overId }];
    }
    return [];
  };

  /* ---- screen-reader announcements: names, never ids */
  const nameOf = (id: UniqueIdentifier): string => {
    const key = norm(id);
    if (key === UNSORTED) return "Unsorted";
    return byId.get(key)?.title ?? groupById.get(key)?.name ?? "item";
  };
  const placeOf = (id: UniqueIdentifier, activeId: UniqueIdentifier): string => {
    const key = norm(id);
    if (key === norm(activeId)) return "its starting position";
    if (key === UNSORTED) return "Unsorted";
    return groupById.get(key) ? `unit ${nameOf(key)}` : `the position of ${nameOf(key)}`;
  };
  const announcements = {
    onDragStart: ({ active: a }: { active: { id: UniqueIdentifier } }) => `Picked up ${nameOf(a.id)}.`,
    onDragOver: ({ active: a, over }: { active: { id: UniqueIdentifier }; over: { id: UniqueIdentifier } | null }) =>
      over ? `${nameOf(a.id)} is over ${placeOf(over.id, a.id)}.` : `${nameOf(a.id)} is not over a drop area.`,
    onDragEnd: ({ active: a, over }: { active: { id: UniqueIdentifier }; over: { id: UniqueIdentifier } | null }) =>
      over ? `Dropped ${nameOf(a.id)} at ${placeOf(over.id, a.id)}.` : `${nameOf(a.id)} was dropped outside; nothing changed.`,
    onDragCancel: ({ active: a }: { active: { id: UniqueIdentifier } }) => `Moving ${nameOf(a.id)} cancelled.`,
  };

  /* ---- drag handlers */
  const onDragStart = (e: DragStartEvent) => {
    const type = (e.active.data.current?.type as "item" | "group") ?? "item";
    setActive({ id: norm(e.active.id), type });
    setDraft({ board, base });
  };

  const onDragOver = (e: DragOverEvent) => {
    const { active: a, over } = e;
    if (!over || active?.type !== "item") return;
    const activeId = String(a.id);
    const overId = norm(over.id);
    const activeRect = a.rect.current.translated;
    const below = !!activeRect && activeRect.top + activeRect.height / 2 > over.rect.top + over.rect.height / 2;
    setDraft((d) => {
      const current = d?.board ?? board;
      const next = moveItemAcross(current, activeId, overId, below);
      return next === current ? d : { board: next, base };
    });
  };

  const commit = async (final: Board) => {
    if (sameBoard(final, base)) return;
    const r = repos();
    if (final.groups.join() !== base.groups.join()) await r.materialGroups.reorder(final.groups);
    await r.materials.applyLayout(toLayout(final));
  };

  const onDragEnd = async (e: DragEndEvent) => {
    const { active: a, over } = e;
    const type = active?.type;
    setActive(null);
    if (!over || !type) return setDraft(null); // dropped outside: revert
    const current = draft?.board ?? board;
    const final =
      type === "group" ? moveGroup(current, norm(a.id), norm(over.id)) : settleWithin(current, String(a.id), norm(over.id));
    setDraft({ board: final, base });
    await commit(final);
  };

  /* ---- actions */
  const actions: MaterialCardActions = {
    onRename: (id, title) => void repos().materials.update(id, { title }),
    onCycleRevision: (id, next) => void repos().materials.setRevision(id, next),
    onDelete: (id) => void repos().materials.remove(id),
  };

  const addUnit = async () => {
    const name = newUnit.trim();
    if (!name) return;
    setNewUnit("");
    await repos().materialGroups.create({ subjectId: subject.id, name });
  };

  /* ---- drop PDFs anywhere on the page */
  const [overlay, setOverlay] = useState(false);
  useEffect(() => {
    let depth = 0;
    const hasFiles = (e: DragEvent) => !!e.dataTransfer?.types?.includes("Files");
    const enter = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      depth++;
      setOverlay(true);
    };
    const leave = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      depth = Math.max(0, depth - 1);
      if (depth === 0) setOverlay(false);
    };
    const over = (e: DragEvent) => {
      if (hasFiles(e)) e.preventDefault(); // allow drop; stops the browser opening the PDF
    };
    const drop = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      depth = 0;
      setOverlay(false);
      void upload(Array.from(e.dataTransfer?.files ?? []));
    };
    window.addEventListener("dragenter", enter);
    window.addEventListener("dragleave", leave);
    window.addEventListener("dragover", over);
    window.addEventListener("drop", drop);
    return () => {
      window.removeEventListener("dragenter", enter);
      window.removeEventListener("dragleave", leave);
      window.removeEventListener("dragover", over);
      window.removeEventListener("drop", drop);
    };
  }, [upload]);

  const showUnsorted = board.items[UNSORTED].length > 0 || pending.length > 0;
  const common = { materials: byId, subjectColor: color, actions, freshIds: fresh };
  const activeMaterial = active?.type === "item" ? byId.get(active.id) : undefined;
  const activeGroup = active?.type === "group" ? groupById.get(active.id) : undefined;
  const total = materials.length;

  return (
    <div className="flex flex-col gap-6">
      {/* upload bar */}
      <div className="flex flex-wrap items-center gap-3 rounded-card border border-dashed border-border-strong px-4 py-3">
        <button
          type="button"
          onClick={() => fileInput.current?.click()}
          className="rounded-pill bg-accent px-4 py-2 text-sm font-medium text-accent-fg transition-transform active:scale-[0.97]"
        >
          Add PDFs
        </button>
        <input
          ref={fileInput}
          type="file"
          accept="application/pdf,.pdf"
          multiple
          className="sr-only"
          aria-label="Choose PDF files to add"
          onChange={(e) => {
            void upload(Array.from(e.target.files ?? []));
            e.target.value = "";
          }}
        />
        <p className="text-sm text-text-muted">or drag PDFs anywhere on this page. They land in Unsorted until you file them.</p>
        {process.env.NODE_ENV !== "production" && (
          <button
            type="button"
            data-testid="dev-sample-pdfs"
            onClick={() =>
              void upload(
                [1, 2, 3].map(
                  (n) =>
                    new File([makeSamplePdf({ title: `${subject.name} - Notes ${n}`, pages: 3 + n * 2 }) as BlobPart], `${subject.name} notes ${n}.pdf`, {
                      type: "application/pdf",
                    }),
                ),
              )
            }
            className="ml-auto rounded-pill border border-border-strong px-3 py-1.5 text-xs text-text-faint hover:text-text"
          >
            Dev: add 3 sample PDFs
          </button>
        )}
      </div>

      {/* upload messages */}
      <AnimatePresence initial={false}>
        {messages.map((m) => (
          <motion.div
            key={m.id}
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, transition: { duration: 0.12 } }}
            transition={spring}
            role={m.kind === "error" ? "alert" : "status"}
            className="flex items-start justify-between gap-3 rounded-card border border-border bg-surface-1 px-4 py-2.5 text-sm"
            style={{ color: m.kind === "error" ? "var(--danger)" : "var(--urgency-near)" }}
          >
            <span>{m.text}</span>
            <button type="button" onClick={() => dismiss(m.id)} className="shrink-0 text-xs text-text-faint hover:text-text" aria-label="Dismiss message">
              Dismiss
            </button>
          </motion.div>
        ))}
      </AnimatePresence>

      {total === 0 && pending.length === 0 && groups.length === 0 && (
        <div className="grid place-items-center gap-1 rounded-panel border border-border bg-surface-1 px-6 py-14 text-center">
          <p className="font-display text-3xl">No materials yet</p>
          <p className="max-w-sm text-sm text-text-muted">Add your lecture PDFs, then group them into units. Your revision progress builds from there.</p>
        </div>
      )}

      <DndContext
        id={`board-${subject.id}`}
        accessibility={{ announcements }}
        sensors={sensors}
        collisionDetection={collision}
        onDragStart={onDragStart}
        onDragOver={onDragOver}
        onDragEnd={(e) => void onDragEnd(e)}
        onDragCancel={() => {
          setActive(null);
          setDraft(null);
        }}
      >
        <div className="flex flex-col gap-8">
          {showUnsorted && (
            <UnitSection {...common} itemIds={board.items[UNSORTED]} pending={pending} />
          )}
          <SortableContext items={board.groups.map((g) => `group:${g}`)} strategy={verticalListSortingStrategy}>
            {board.groups.map((gid) => {
              const group = groupById.get(gid);
              if (!group) return null;
              return (
                <SortableUnitSection
                  key={gid}
                  {...common}
                  group={group}
                  itemIds={board.items[gid] ?? []}
                  onRename={(id, name) => void repos().materialGroups.rename(id, name)}
                  onDelete={(id) => void repos().materialGroups.remove(id)}
                />
              );
            })}
          </SortableContext>
        </div>

        <DragOverlay dropAnimation={{ duration: 200, easing: "cubic-bezier(0.16, 1, 0.3, 1)" }}>
          {activeMaterial ? (
            <div className="w-44 rotate-1">
              <MaterialCardView material={activeMaterial} subjectColor={color} dragging />
            </div>
          ) : activeGroup ? (
            <div className="rounded-pill border border-accent bg-surface-2 px-4 py-2 text-sm shadow-elev-3">{activeGroup.name}</div>
          ) : null}
        </DragOverlay>
      </DndContext>

      {/* add unit */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void addUnit();
        }}
        className="flex max-w-md items-center gap-2"
      >
        <label htmlFor="new-unit" className="sr-only">
          Add a unit
        </label>
        <input
          id="new-unit"
          value={newUnit}
          maxLength={60}
          onChange={(e) => setNewUnit(e.target.value)}
          placeholder={groups.length === 0 ? "Add your first unit, e.g. Unit 1" : "Add a unit"}
          className="flex-1 rounded-card border border-dashed border-border-strong bg-transparent px-4 py-2.5 text-sm outline-none placeholder:text-text-faint focus:border-accent focus-visible:outline-none"
        />
        <button
          type="submit"
          disabled={!newUnit.trim()}
          className="rounded-card border border-border-strong px-4 py-2.5 text-sm text-text-muted transition-colors hover:bg-surface-2 hover:text-text disabled:opacity-40"
        >
          Add unit
        </button>
      </form>

      {/* page-wide drop overlay */}
      <AnimatePresence>
        {overlay && (
          <motion.div
            key="drop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0, transition: { duration: 0.12 } }}
            className="pointer-events-none fixed inset-0 z-50 grid place-items-center bg-bg/70 backdrop-blur-sm"
          >
            <div className="rounded-panel border-2 border-dashed border-accent bg-surface-2 px-10 py-8 text-center shadow-elev-3">
              <p className="font-display text-3xl">Drop PDFs to add to {subject.name}</p>
              <p className="mt-1 text-sm text-text-muted">They&apos;ll wait in Unsorted.</p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
