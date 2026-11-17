/**
 * Rules for accepting uploaded files (pure; the pdf.js work lives in `pdf.ts`).
 * Blueprint risk #5: very large scans hurt rendering, so we warn above 50 MB and
 * refuse above 200 MB. PDFs only for now.
 */
export const WARN_BYTES = 50 * 1024 * 1024;
export const MAX_BYTES = 200 * 1024 * 1024;

export type IngestVerdict =
  | { ok: true; warning?: string }
  | { ok: false; reason: string };

const mb = (n: number) => `${Math.round(n / (1024 * 1024))} MB`;

export function checkFile(file: { name: string; size: number; type: string }): IngestVerdict {
  const looksPdf = file.type === "application/pdf" || /\.pdf$/i.test(file.name);
  if (!looksPdf) return { ok: false, reason: `${file.name}: only PDF files are supported for now.` };
  if (file.size === 0) return { ok: false, reason: `${file.name}: the file is empty.` };
  if (file.size > MAX_BYTES) return { ok: false, reason: `${file.name}: ${mb(file.size)} is over the ${mb(MAX_BYTES)} limit.` };
  if (file.size > WARN_BYTES) return { ok: true, warning: `${file.name} is ${mb(file.size)}; it may open slowly.` };
  return { ok: true };
}

/** "Unit 4 — Entropy (final).PDF" → "Unit 4 — Entropy (final)". */
export function titleFromFilename(name: string): string {
  const base = name.replace(/\.pdf$/i, "").replace(/[_]+/g, " ").replace(/\s+/g, " ").trim();
  return base || "Untitled PDF";
}

/** Real PDFs start with "%PDF-" within the first 1 KB. Cheap guard against renamed files. */
export function hasPdfHeader(bytes: Uint8Array): boolean {
  const head = new TextDecoder("latin1").decode(bytes.subarray(0, 1024));
  return head.includes("%PDF-");
}
