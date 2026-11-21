"use client";

import * as Dialog from "@radix-ui/react-dialog";
import { format } from "date-fns";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { HoldToConfirm } from "@/components/ui/hold-to-confirm";
import { BackupError, backupFilename, packBackup, readBackup, readManifest, type BackupManifest } from "@/lib/backup/format";
import {
  describeBackupAge,
  formatBytes,
  getLastBackup,
  markBackup,
  requestPersist,
  storageStatus,
  type StorageStatus,
} from "@/lib/backup/storage";
import { getRepositories } from "@/lib/repositories";
import { useShell } from "@/lib/shell";
import { useTransition } from "@/lib/use-transition";
import { ghostBtn, primaryBtn } from "@/components/schedule/form-ui";
import { useFocusReturn } from "@/lib/use-focus-return";

type Counts = Awaited<ReturnType<ReturnType<typeof getRepositories>["backup"]["counts"]>>;

function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

const summary = (c: Pick<Counts, "subjects" | "materials" | "notes" | "exams" | "deadlines">) =>
  [
    `${c.subjects} ${c.subjects === 1 ? "subject" : "subjects"}`,
    `${c.materials} ${c.materials === 1 ? "PDF" : "PDFs"}`,
    `${c.notes} ${c.notes === 1 ? "note" : "notes"}`,
    `${c.exams} ${c.exams === 1 ? "exam" : "exams"}`,
    `${c.deadlines} ${c.deadlines === 1 ? "deadline" : "deadlines"}`,
  ].join(" · ");

/**
 * Backup & storage (blueprint risk #2: losing a student's notes is fatal). Your data
 * lives in this browser only; this dialog says so plainly, asks the browser not to
 * evict it, and makes export and restore one click each.
 */
export function BackupDialog() {
  const open = useShell((s) => s.backupOpen);
  const setOpen = useShell((s) => s.setBackupOpen);
  const enter = useTransition("smooth");
  const focusReturn = useFocusReturn();
  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <AnimatePresence>
        {open && (
          <Dialog.Portal forceMount>
            <Dialog.Overlay asChild forceMount>
              <motion.div
                className="fixed inset-0 z-50 grid place-items-end bg-black/55 backdrop-blur-sm sm:place-items-center sm:p-4"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0, transition: { duration: 0.12 } }}
                transition={{ duration: 0.2 }}
              >
                <Dialog.Content asChild forceMount aria-describedby="backup-desc" {...focusReturn}>
                  <motion.div
                    className="flex max-h-[92dvh] w-full max-w-lg flex-col gap-6 overflow-y-auto rounded-t-panel border border-border-strong bg-surface-2 p-6 shadow-elev-3 sm:rounded-panel"
                    initial={{ opacity: 0, y: 16, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 8, transition: { duration: 0.14 } }}
                    transition={enter}
                  >
                    <BackupBody onClose={() => setOpen(false)} />
                  </motion.div>
                </Dialog.Content>
              </motion.div>
            </Dialog.Overlay>
          </Dialog.Portal>
        )}
      </AnimatePresence>
    </Dialog.Root>
  );
}

function BackupBody({ onClose }: { onClose: () => void }) {
  const [status, setStatus] = useState<StorageStatus | null>(null);
  const [counts, setCounts] = useState<Counts | null>(null);
  const [last, setLast] = useState<number | null>(null);
  const [now, setNow] = useState(0);
  const [busy, setBusy] = useState<"export" | "read" | "restore" | null>(null);
  const [message, setMessage] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const [restore, setRestore] = useState<{ file: File; manifest: BackupManifest } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const previewRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let live = true;
    void Promise.all([storageStatus(), getRepositories().backup.counts()]).then(([s, c]) => {
      if (!live) return;
      setStatus(s);
      setCounts(c);
      setLast(getLastBackup());
      setNow(Date.now());
    });
    return () => {
      live = false;
    };
  }, []);

  // the restore button is at the bottom of a tall dialog: bring the preview (and it) into view
  useEffect(() => {
    if (restore) previewRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [restore]);

  const doExport = async () => {
    setBusy("export");
    setMessage(null);
    try {
      const data = await getRepositories().backup.export();
      const zip = await packBackup(data);
      const name = backupFilename();
      download(zip, name);
      markBackup();
      setLast(getLastBackup());
      setNow(Date.now());
      setMessage({ kind: "ok", text: `Saved ${name} (${formatBytes(zip.size)}). Keep it somewhere safe: cloud drive, USB stick, email to yourself.` });
    } catch {
      setMessage({ kind: "error", text: "The backup couldn’t be created. If you have a lot of PDFs, try closing other tabs and again." });
    } finally {
      setBusy(null);
    }
  };

  const pick = async (file: File | undefined) => {
    if (!file) return;
    setBusy("read");
    setMessage(null);
    setRestore(null);
    try {
      setRestore({ file, manifest: await readManifest(file) });
    } catch (e) {
      setMessage({ kind: "error", text: e instanceof BackupError ? e.message : "That file couldn’t be read." });
    } finally {
      setBusy(null);
    }
  };

  const doRestore = async () => {
    if (!restore) return;
    setBusy("restore");
    setMessage(null);
    try {
      const repos = getRepositories();
      const { payload } = await readBackup(restore.file, repos.backup.tableNames()); // validated before anything is touched
      await repos.backup.restore(payload);
      // a full page load on purpose (not router.push): every screen, cache and live query starts fresh on the restored data
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      window.location.assign("/today");
    } catch (e) {
      setBusy(null);
      setMessage({ kind: "error", text: e instanceof BackupError ? `${e.message} Nothing was changed.` : "The restore failed, and nothing was changed." });
    }
  };

  const protectedNow = status?.persisted === true;

  return (
    <>
      <div>
        <Dialog.Title className="font-display text-3xl leading-tight">Back up & storage</Dialog.Title>
        <Dialog.Description id="backup-desc" className="mt-1 text-sm text-text-muted">
          Cadence keeps everything on this device, in this browser. There’s no account and no server, so a backup is your safety net.
        </Dialog.Description>
      </div>

      <section className="flex flex-col gap-2 rounded-card border border-border bg-surface-1 p-4" aria-label="Storage">
        <p className="flex items-center gap-2 text-sm font-medium">
          <span className="size-2 rounded-pill" style={{ background: protectedNow ? "var(--subject-5)" : status?.persisted === false ? "var(--urgency-near)" : "var(--text-faint)" }} aria-hidden />
          {status === null ? "Checking storage…" : protectedNow ? "Protected: the browser won’t clear this on its own" : status.persisted === false ? "Not protected: the browser may clear it if the device runs low on space" : "Stored on this device only"}
        </p>
        {counts && <p className="tabular text-sm text-text-muted">{summary(counts)}{counts.pdfBytes ? ` · ${formatBytes(counts.pdfBytes)} of PDFs` : ""}</p>}
        {status?.usage !== undefined && status.quota ? <p className="tabular text-xs text-text-faint">Using {formatBytes(status.usage)} of about {formatBytes(status.quota)} available to this site.</p> : null}
        {status?.persisted === false && (
          <div>
            <button
              type="button"
              className={`${ghostBtn} mt-1`}
              onClick={async () => {
                const ok = await requestPersist();
                setStatus(await storageStatus());
                if (!ok) setMessage({ kind: "error", text: "The browser said no for now. Browsers usually agree once you use the site more, or when it’s installed as an app. A backup covers you meanwhile." });
              }}
            >
              Ask the browser to protect it
            </button>
          </div>
        )}
      </section>

      <section className="flex flex-col gap-3" aria-label="Export">
        <h3 className="font-mono text-xs uppercase tracking-widest text-text-faint">Back up</h3>
        <p className="text-sm text-text-muted">One .zip with your subjects, notes, highlights, schedule and every PDF. Last backup: <span className="text-text">{describeBackupAge(last, now)}</span>.</p>
        <div>
          <button type="button" className={primaryBtn} onClick={() => void doExport()} disabled={busy !== null}>
            {busy === "export" ? "Packing…" : "Download backup"}
          </button>
        </div>
      </section>

      <section className="flex flex-col gap-3" aria-label="Restore">
        <h3 className="font-mono text-xs uppercase tracking-widest text-text-faint">Restore</h3>
        <p className="text-sm text-text-muted">Choose a backup you made earlier. You’ll see what’s in it before anything changes.</p>
        <input ref={fileRef} type="file" accept=".zip,application/zip" className="sr-only" aria-label="Choose a backup file" onChange={(e) => { void pick(e.target.files?.[0]); e.target.value = ""; }} />
        <div>
          <button type="button" className={ghostBtn} onClick={() => fileRef.current?.click()} disabled={busy !== null}>
            {busy === "read" ? "Reading…" : "Choose backup file…"}
          </button>
        </div>
        {restore && (
          <div ref={previewRef} className="flex flex-col gap-3 rounded-card border border-border-strong bg-surface-1 p-4" role="group" aria-label="Restore preview">
            <p className="text-sm">
              <span className="font-medium">{restore.file.name}</span>
              <span className="text-text-muted"> · saved {format(restore.manifest.exportedAt, "d MMM yyyy, HH:mm")}</span>
            </p>
            <p className="tabular text-sm text-text-muted">
              {summary({ subjects: restore.manifest.counts.subjects ?? 0, materials: restore.manifest.counts.materials ?? 0, notes: restore.manifest.counts.notes ?? 0, exams: restore.manifest.counts.exams ?? 0, deadlines: restore.manifest.counts.deadlines ?? 0 })}
            </p>
            <p className="text-sm" style={{ color: "var(--urgency-near)" }}>
              Restoring replaces everything currently on this device. Download a backup first if you want to keep it.
            </p>
            <div className="flex items-center gap-3">
              {busy === "restore" ? <span role="status" className="text-sm text-text-muted">Restoring…</span> : <HoldToConfirm label="Hold to replace everything" onConfirm={() => void doRestore()} />}
              <button type="button" className="text-sm text-text-faint hover:text-text" onClick={() => setRestore(null)} disabled={busy === "restore"}>
                Cancel
              </button>
            </div>
          </div>
        )}
      </section>

      {message && (
        <p role={message.kind === "error" ? "alert" : "status"} className="rounded-chip border px-3 py-2 text-sm" style={{ borderColor: message.kind === "error" ? "color-mix(in oklab, var(--urgency-now) 45%, transparent)" : "var(--border-strong)", color: message.kind === "error" ? "var(--urgency-now)" : "var(--text-muted)" }}>
          {message.text}
        </p>
      )}

      <div className="flex justify-end">
        <button type="button" className={ghostBtn} onClick={onClose}>
          Close
        </button>
      </div>
    </>
  );
}
