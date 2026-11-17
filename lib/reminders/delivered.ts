import { DAY } from "@/lib/schedule/time";

/**
 * Which reminder events have already been shown, so a nudge fires once — even
 * across reloads. Pure helpers (storage injected) so they're unit-testable.
 * Entries are `{ [eventKey]: shownAtEpochMs }`, pruned after 2 days.
 */
export type DeliveredMap = Record<string, number>;

export const DELIVERED_KEY = "cadence:delivered";
const TTL = 2 * DAY;

export function pruneDelivered(map: DeliveredMap, now: number): DeliveredMap {
  const out: DeliveredMap = {};
  for (const [k, at] of Object.entries(map)) if (now - at < TTL) out[k] = at;
  return out;
}

export function markDelivered(map: DeliveredMap, keys: string[], now: number): DeliveredMap {
  const next = { ...map };
  for (const k of keys) next[k] = now;
  return pruneDelivered(next, now);
}

export function loadDelivered(storage: Pick<Storage, "getItem"> | undefined, now: number): DeliveredMap {
  try {
    const raw = storage?.getItem(DELIVERED_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object") return {};
    const clean: DeliveredMap = {};
    for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
      if (typeof v === "number") clean[k] = v;
    }
    return pruneDelivered(clean, now);
  } catch {
    return {};
  }
}

export function saveDelivered(storage: Pick<Storage, "setItem"> | undefined, map: DeliveredMap): void {
  try {
    storage?.setItem(DELIVERED_KEY, JSON.stringify(map));
  } catch {
    /* storage unavailable: nudges may repeat after reload, nothing worse */
  }
}
