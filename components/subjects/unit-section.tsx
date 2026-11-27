"use client";

import { useDroppable } from "@dnd-kit/core";
import { SortableContext, rectSortingStrategy, useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import type { Material, MaterialGroup } from "@/lib/db/types";
import { Skeleton } from "@/components/ds/skeleton";
import { Surface } from "@/components/ds/surface";
import { UNSORTED } from "@/lib/materials/board";
import { unitAnchor } from "@/lib/routes";
import { materialStats } from "@/lib/subjects/stats";
import { EditableText } from "./editable-text";
import { SortableMaterialCard, type MaterialCardActions } from "./material-card";

const GRID = "grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4";

/** Empty-unit / Unsorted drop target body. */
function DropBody({ id, empty, hint, children }: { id: string; empty: boolean; hint: string; children: React.ReactNode }) {
  const { setNodeRef, isOver } = useDroppable({ id, data: { type: "container" } });
  return (
    <div
      ref={setNodeRef}
      className={`min-h-24 rounded-card transition-colors ${isOver ? "bg-accent-soft" : ""} ${
        empty ? "grid place-items-center border border-dashed border-border-strong text-sm text-text-faint" : ""
      }`}
    >
      {empty ? hint : children}
    </div>
  );
}

export interface UnitSectionProps {
  /** undefined = the Unsorted bucket */
  group?: MaterialGroup;
  itemIds: string[];
  materials: Map<string, Material>;
  subjectColor: string;
  actions: MaterialCardActions;
  freshIds: Set<string>;
  /** placeholders for PDFs still being read (Unsorted only) */
  pending?: { key: string; name: string }[];
  onRename?: (id: string, name: string) => void;
  onDelete?: (id: string) => void;
}

/** A unit that can be dragged to reorder (everything except Unsorted). */
export function SortableUnitSection(props: UnitSectionProps & { group: MaterialGroup }) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({
    id: `group:${props.group.id}`,
    data: { type: "group", groupId: props.group.id },
  });
  const handle = (
    <button
      type="button"
      ref={setActivatorNodeRef}
      {...attributes}
      {...listeners}
      aria-label={`Move unit ${props.group.name}`}
      className="relative grid size-7 shrink-0 pointer-coarse:size-11 cursor-grab place-items-center rounded-pill text-text-faint transition-colors hover:bg-surface-2 hover:text-text"
    >
      <span aria-hidden>⠿</span>
    </button>
  );
  return (
    <div ref={setNodeRef} style={{ transform: CSS.Transform.toString(transform), transition, opacity: isDragging ? 0.4 : 1 }}>
      <UnitSection {...props} handle={handle} />
    </div>
  );
}

export function UnitSection({
  group,
  itemIds,
  materials,
  subjectColor,
  actions,
  freshIds,
  pending = [],
  onRename,
  onDelete,
  handle,
}: UnitSectionProps & { handle?: React.ReactNode }) {
  const id = group?.id ?? UNSORTED;
  const items = itemIds.map((i) => materials.get(i)).filter((m): m is Material => !!m);
  const stats = materialStats(items);

  return (
    <section
      id={group ? unitAnchor(group.id) : undefined}
      className="flex scroll-mt-24 flex-col gap-3"
      aria-label={group ? `Unit: ${group.name}` : "Unsorted materials"}
    >
      <header className="flex items-center gap-2">
        {handle}
        <h3 className="min-w-0 flex-1 text-base font-medium">
          {group && onRename ? (
            <EditableText value={group.name} label="Unit name" onSave={(n) => onRename(group.id, n)} maxLength={60} />
          ) : (
            <span className="text-text-muted">Unsorted</span>
          )}
        </h3>
        <span className="tabular shrink-0 text-xs text-text-faint">
          {stats.total === 0 ? "empty" : `${stats.revised}/${stats.total} revised`}
        </span>
        {group && onDelete && (
          <button
            type="button"
            onClick={() => onDelete(group.id)}
            aria-label={`Delete unit ${group.name}`}
            className="relative grid size-7 shrink-0 pointer-coarse:size-11 place-items-center rounded-pill text-text-faint transition-colors hover:bg-surface-2 hover:text-text"
            title={stats.total ? "Materials move to Unsorted" : "Delete unit"}
          >
            <span aria-hidden>✕</span>
          </button>
        )}
      </header>

      <SortableContext id={id} items={itemIds} strategy={rectSortingStrategy}>
        <DropBody id={id} empty={items.length === 0 && pending.length === 0} hint={group ? "Drag PDFs here" : "Nothing unsorted"}>
          <div className={GRID}>
            {items.map((m) => (
              <SortableMaterialCard key={m.id} material={m} subjectColor={subjectColor} actions={actions} fresh={freshIds.has(m.id)} />
            ))}
            {pending.map((p) => (
              <Surface key={p.key} className="flex flex-col gap-3 p-3" aria-busy="true">
                <Skeleton className="aspect-[3/4] w-full" />
                <span className="truncate text-xs text-text-muted">Reading {p.name}…</span>
              </Surface>
            ))}
          </div>
        </DropBody>
      </SortableContext>
    </section>
  );
}
