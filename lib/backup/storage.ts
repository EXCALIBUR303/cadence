/**
 * Storage status, the "ask the browser to keep my data" request, and the last-backup
 * stamp. Browser APIs are all optional (private windows, old Safari), so every call
 * degrades to "unknown" rather than throwing.
 */

export interface StorageStatus {
  /** true = the browser promised not to evict; false = it may; null = can't tell */
  persisted: boolean | null;
  usage?: number;
  quota?: number;
}

export async function storageStatus(): Promise<StorageStatus> {
  try {
    const s = typeof navigator !== "undefined" ? navigator.storage : undefined;
    if (!s) return { persisted: null };
    const [persisted, est] = await Promise.all([s.persisted?.() ?? Promise.resolve(null), s.estimate?.() ?? Promise.resolve(undefined)]);
    return { persisted, usage: est?.usage, quota: est?.quota };
  } catch {
    return { persisted: null };
  }
}

/** Ask the browser not to evict our data. Resolves to whether it agreed. */
export async function requestPersist(): Promise<boolean> {
  try {
    return (await navigator.storage?.persist?.()) ?? false;
  } catch {
    return false;
  }
}

const LAST_BACKUP = "cadence:last-backup";
const PERSIST_ASKED = "cadence:persist-asked";

export function getLastBackup(): number | null {
  try {
    const v = Number(localStorage.getItem(LAST_BACKUP));
    return Number.isFinite(v) && v > 0 ? v : null;
  } catch {
    return null;
  }
}

export function markBackup(at = Date.now()): void {
  try {
    localStorage.setItem(LAST_BACKUP, String(at));
  } catch {
    /* ignore */
  }
}

/** Ask for persistence at most once per device, and only once there's something to protect. */
export async function maybeRequestPersist(hasData: boolean): Promise<void> {
  if (!hasData) return;
  try {
    if (localStorage.getItem(PERSIST_ASKED)) return;
    localStorage.setItem(PERSIST_ASKED, "1");
  } catch {
    return;
  }
  await requestPersist();
}

export function formatBytes(n: number): string {
  if (!Number.isFinite(n) || n < 0) return "—";
  if (n < 1024) return `${Math.round(n)} B`;
  const units = ["KB", "MB", "GB", "TB"];
  let v = n / 1024;
  let i = 0;
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024;
    i++;
  }
  return `${v >= 100 || Number.isInteger(v) ? Math.round(v) : v.toFixed(1)} ${units[i]}`;
}

const DAY = 86_400_000;

/** How stale the last backup is: drives the badge colour and wording. */
export type BackupHealth = "none" | "fresh" | "stale";

export function backupHealth(last: number | null, now: number, hasData: boolean): BackupHealth {
  if (!hasData) return "fresh"; // nothing to lose yet
  if (last === null) return "none";
  return now - last > 30 * DAY ? "stale" : "fresh";
}

export function describeBackupAge(last: number | null, now: number): string {
  if (last === null) return "never";
  const days = Math.floor((now - last) / DAY);
  if (days <= 0) return "today";
  if (days === 1) return "yesterday";
  return `${days} days ago`;
}
