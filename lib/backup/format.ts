import { Zip, ZipDeflate, ZipPassThrough, strFromU8, strToU8, unzipSync } from "fflate";

/**
 * Cadence backup file: a plain .zip anyone can open.
 *
 *   manifest.json   what this is, when, what's inside (read first, for the preview)
 *   data.json       every table as { tableName: rows[] }
 *   files/0 files/1 …  the stored blobs (PDFs, thumbnails, the timetable photo), mapped
 *                      back to their ids by the manifest
 *
 * Pure (no IndexedDB): the repository supplies and receives the data.
 */

export const BACKUP_APP = "cadence";
/**
 * 2 (stage 7b): adds the `pageText` table. A version-1 file still restores: its missing table
 * restores empty and the PDFs' text is read again in the background.
 * 3 (V3 task 8): adds the `focusLog` table. Older files still restore: it restores empty.
 */
export const BACKUP_VERSION = 3;

export interface BackupManifest {
  app: typeof BACKUP_APP;
  version: number;
  /** Dexie schema version of the app that wrote it */
  schema: number;
  exportedAt: number;
  counts: Record<string, number>;
  blobs: Array<{ id: string; type: string; size: number; file: string }>;
}

export interface BackupPayload {
  tables: Record<string, unknown[]>;
  blobs: Array<{ id: string; data: Blob }>;
}

export class BackupError extends Error {}

/** Build the zip. Blobs are stored uncompressed (PDFs and JPEGs are already compressed). */
export async function packBackup(input: BackupPayload & { schema: number; now?: number }): Promise<Blob> {
  const parts: Uint8Array[] = [];
  let finish!: () => void;
  let fail!: (e: Error) => void;
  const done = new Promise<void>((res, rej) => {
    finish = res;
    fail = rej;
  });
  const zip = new Zip((err, chunk, final) => {
    if (err) return fail(err);
    parts.push(chunk);
    if (final) finish();
  });

  const manifest: BackupManifest = {
    app: BACKUP_APP,
    version: BACKUP_VERSION,
    schema: input.schema,
    exportedAt: input.now ?? Date.now(),
    counts: Object.fromEntries(Object.entries(input.tables).map(([k, v]) => [k, v.length])),
    blobs: [],
  };

  const addText = (name: string, text: string) => {
    const f = new ZipDeflate(name, { level: 6 });
    zip.add(f);
    f.push(strToU8(text), true);
  };

  const files: Array<{ name: string; bytes: Uint8Array }> = [];
  for (let i = 0; i < input.blobs.length; i++) {
    const b = input.blobs[i];
    const bytes = new Uint8Array(await b.data.arrayBuffer());
    const file = `files/${i}`;
    manifest.blobs.push({ id: b.id, type: b.data.type, size: bytes.length, file });
    files.push({ name: file, bytes });
  }

  addText("manifest.json", JSON.stringify(manifest, null, 2));
  addText("data.json", JSON.stringify(input.tables));
  for (const f of files) {
    const entry = new ZipPassThrough(f.name);
    zip.add(entry);
    entry.push(f.bytes, true);
  }
  zip.end();
  await done;
  return new Blob(parts as BlobPart[], { type: "application/zip" });
}

function parseManifest(raw: Uint8Array | undefined): BackupManifest {
  if (!raw) throw new BackupError("This isn’t a Cadence backup (no manifest).");
  let m: Partial<BackupManifest>;
  try {
    m = JSON.parse(strFromU8(raw)) as Partial<BackupManifest>;
  } catch {
    throw new BackupError("This backup’s manifest is damaged.");
  }
  if (m.app !== BACKUP_APP) throw new BackupError("This isn’t a Cadence backup.");
  if (typeof m.version !== "number" || m.version < 1) throw new BackupError("This backup has no version number.");
  if (m.version > BACKUP_VERSION) throw new BackupError("This backup was made by a newer version of Cadence. Update the app and try again.");
  if (!m.counts || typeof m.counts !== "object" || !Array.isArray(m.blobs)) throw new BackupError("This backup’s manifest is incomplete.");
  return m as BackupManifest;
}

async function unzipFile(file: Blob, filter?: (name: string) => boolean): Promise<Record<string, Uint8Array>> {
  try {
    return unzipSync(new Uint8Array(await file.arrayBuffer()), filter ? { filter: (f) => filter(f.name) } : undefined);
  } catch {
    throw new BackupError("This file isn’t a readable .zip backup.");
  }
}

/** Read only the manifest (cheap), for the "this backup contains…" preview. */
export async function readManifest(file: Blob): Promise<BackupManifest> {
  const entries = await unzipFile(file, (n) => n === "manifest.json");
  return parseManifest(entries["manifest.json"]);
}

/**
 * Read and validate a whole backup. Everything is checked before anything is returned,
 * so a bad file never reaches the database: tables must be arrays of rows with string
 * ids, and every blob in the manifest must exist with the size it claims.
 */
export async function readBackup(file: Blob, knownTables: string[]): Promise<{ manifest: BackupManifest; payload: BackupPayload }> {
  const entries = await unzipFile(file);
  const manifest = parseManifest(entries["manifest.json"]);

  const rawData = entries["data.json"];
  if (!rawData) throw new BackupError("This backup is missing its data.");
  let data: Record<string, unknown>;
  try {
    data = JSON.parse(strFromU8(rawData)) as Record<string, unknown>;
  } catch {
    throw new BackupError("This backup’s data is damaged.");
  }

  const tables: Record<string, unknown[]> = {};
  for (const name of knownTables) {
    const rows = data[name];
    if (rows === undefined) continue; // an older backup without this table: it restores empty
    if (!Array.isArray(rows)) throw new BackupError(`This backup’s “${name}” data is damaged.`);
    for (const r of rows) {
      if (!r || typeof r !== "object" || typeof (r as { id?: unknown }).id !== "string") {
        throw new BackupError(`This backup’s “${name}” data has a row without an id.`);
      }
    }
    tables[name] = rows;
  }

  const blobs: BackupPayload["blobs"] = [];
  const seen = new Set<string>();
  for (const b of manifest.blobs) {
    const bytes = entries[b.file];
    if (!bytes) throw new BackupError("This backup is missing one of its files.");
    if (bytes.length !== b.size) throw new BackupError("One of this backup’s files is damaged (wrong size).");
    if (seen.has(b.id)) throw new BackupError("This backup lists the same file twice.");
    seen.add(b.id);
    blobs.push({ id: b.id, data: new Blob([bytes as BlobPart], { type: b.type }) });
  }

  // a material that claims a PDF must have it, or the student would restore a broken card
  const materials = (tables.materials ?? []) as Array<{ id: string; kind?: string; blobRef?: string }>;
  for (const m of materials) {
    if (m.kind === "pdf" && m.blobRef && !seen.has(m.blobRef)) {
      throw new BackupError("This backup is incomplete: a PDF is listed but its file isn’t in the zip.");
    }
  }
  return { manifest, payload: { tables, blobs } };
}

export function backupFilename(now = new Date()): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `cadence-backup-${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}.zip`;
}
