import type { ID, Material, MaterialGroup } from "@/lib/db/types";

/**
 * The materials board of one subject: ordered units, each holding ordered material
 * ids. Pure functions so drag-and-drop logic is testable without a DOM. `UNSORTED`
 * is the bucket for materials without a unit (new uploads land here).
 */
export const UNSORTED = "unsorted";

export interface Board {
  /** unit ids in display order, excluding UNSORTED (rendered first when non-empty) */
  groups: ID[];
  /** unit id (or UNSORTED) -> material ids in order */
  items: Record<string, ID[]>;
}

export function buildBoard(groups: MaterialGroup[], materials: Material[]): Board {
  const sortedGroups = [...groups].sort((a, b) => a.order - b.order);
  const known = new Set(sortedGroups.map((g) => g.id));
  const items: Board["items"] = { [UNSORTED]: [] };
  for (const g of sortedGroups) items[g.id] = [];
  for (const m of [...materials].sort((a, b) => a.order - b.order)) {
    const key = m.groupId && known.has(m.groupId) ? m.groupId : UNSORTED; // orphans fall back to Unsorted
    items[key].push(m.id);
  }
  return { groups: sortedGroups.map((g) => g.id), items };
}

/** Which container (unit / UNSORTED) holds `id`? `id` may be a material or a container id. */
export function findContainer(board: Board, id: string): string | undefined {
  if (id in board.items) return id;
  return Object.keys(board.items).find((k) => board.items[k].includes(id));
}

function insertAt<T>(list: T[], index: number, value: T): T[] {
  const copy = [...list];
  copy.splice(Math.max(0, Math.min(index, copy.length)), 0, value);
  return copy;
}

export function arrayMove<T>(list: T[], from: number, to: number): T[] {
  const copy = [...list];
  const [item] = copy.splice(from, 1);
  copy.splice(Math.max(0, Math.min(to, copy.length)), 0, item);
  return copy;
}

/**
 * While dragging a material over another container (or an item in it): move it there.
 * Dropping on the container itself appends. Same-container hovers are a no-op here
 * (reordering inside a unit is finalised at drop time with `settleWithin`).
 */
export function moveItemAcross(board: Board, activeId: ID, overId: string, below = false): Board {
  const from = findContainer(board, activeId);
  const to = findContainer(board, overId);
  if (!from || !to || from === to) return board;
  const overIsContainer = overId in board.items;
  const overIndex = overIsContainer ? board.items[to].length : board.items[to].indexOf(overId) + (below ? 1 : 0);
  return {
    ...board,
    items: {
      ...board.items,
      [from]: board.items[from].filter((id) => id !== activeId),
      [to]: insertAt(board.items[to], overIndex, activeId),
    },
  };
}

/** At drop time: reorder `activeId` to sit where `overId` is, inside the same container. */
export function settleWithin(board: Board, activeId: ID, overId: string): Board {
  const c = findContainer(board, activeId);
  if (!c || c !== findContainer(board, overId) || overId in board.items) return board;
  const list = board.items[c];
  const from = list.indexOf(activeId);
  const to = list.indexOf(overId);
  if (from === to || from < 0 || to < 0) return board;
  return { ...board, items: { ...board.items, [c]: arrayMove(list, from, to) } };
}

export function moveGroup(board: Board, activeGroup: ID, overGroup: ID): Board {
  const from = board.groups.indexOf(activeGroup);
  const to = board.groups.indexOf(overGroup);
  if (from < 0 || to < 0 || from === to) return board;
  return { ...board, groups: arrayMove(board.groups, from, to) };
}

/** Layout payload for `repos.materials.applyLayout`. */
export function toLayout(board: Board): Array<{ groupId?: ID; ids: ID[] }> {
  return [
    { groupId: undefined, ids: board.items[UNSORTED] ?? [] },
    ...board.groups.map((g) => ({ groupId: g, ids: board.items[g] ?? [] })),
  ];
}

export function sameBoard(a: Board, b: Board): boolean {
  if (a.groups.join() !== b.groups.join()) return false;
  const keys = new Set([...Object.keys(a.items), ...Object.keys(b.items)]);
  for (const k of keys) if ((a.items[k] ?? []).join() !== (b.items[k] ?? []).join()) return false;
  return true;
}
