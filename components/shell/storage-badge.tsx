"use client";

import { useEffect, useState } from "react";
import { backupHealth, describeBackupAge, getLastBackup, maybeRequestPersist, type BackupHealth } from "@/lib/backup/storage";
import { getRepositories } from "@/lib/repositories";
import { useShell } from "@/lib/shell";

/**
 * The always-visible "Storage: local on this device" badge (blueprint risk #2). Calm
 * when you're backed up (or have nothing to lose yet), amber when there is data and no
 * recent backup. It also asks the browser to protect the data, once, as soon as there
 * is something worth protecting.
 */
export function StorageBadge() {
  const backupOpen = useShell((s) => s.backupOpen);
  const [state, setState] = useState<{ health: BackupHealth; last: number | null; now: number } | null>(null);

  useEffect(() => {
    let live = true;
    void (async () => {
      try {
        const c = await getRepositories().backup.counts();
        const hasData = c.materials + c.notes > 0;
        await maybeRequestPersist(hasData);
        const last = getLastBackup();
        const now = Date.now();
        if (live) setState({ health: backupHealth(last, now, hasData), last, now });
      } catch {
        /* no IndexedDB: onboarding already said so */
      }
    })();
    return () => {
      live = false;
    };
  }, [backupOpen]);

  if (!state) return null;
  const warn = state.health !== "fresh";
  return (
    <button
      type="button"
      onClick={() => useShell.getState().setBackupOpen(true)}
      className="inline-flex items-center gap-2 rounded-pill border border-border bg-surface-1 px-3 py-1.5 text-xs text-text-muted transition-colors hover:bg-surface-2 hover:text-text pointer-coarse:min-h-11"
    >
      <span className="size-1.5 rounded-pill" style={{ background: warn ? "var(--urgency-near)" : "var(--subject-5)" }} aria-hidden />
      Stored on this device only
      <span aria-hidden className="text-text-faint">·</span>
      <span style={{ color: warn ? "var(--urgency-near)" : undefined }}>{state.health === "none" ? "Not backed up yet" : state.health === "stale" ? "Back up soon" : "Back up"}</span>
      <span className="sr-only">. Last backup: {describeBackupAge(state.last, state.now)}. Opens backup and storage.</span>
    </button>
  );
}
