import { getRepositories } from "@/lib/repositories";
import { openPdf } from "@/lib/study/pdf-document";
import { plainPageText } from "@/lib/study/pdf-search";
import { idle, readPageItems } from "@/lib/study/pdf-text";

/**
 * Fills the `pageText` table (schema v2) that ⌘K searches. Client only.
 *
 * One PDF at a time, ten pages at a time, each chunk in idle time, so a long PDF never holds up
 * the page. Pages already stored are skipped, so an interrupted run (a closed tab) carries on
 * where it stopped next time. A PDF that can't be read gets empty pages, so it isn't retried on
 * every load.
 */
const CHUNK = 10;
const queue: string[] = [];
let running = false;

/** Read a PDF's text now (after an upload). */
export function indexPdfText(materialId: string): Promise<void> {
  if (!queue.includes(materialId)) queue.push(materialId);
  return run();
}

/** Read the text of every PDF that doesn't have it yet (added before v2, or restored from a v1 backup). */
export async function backfillPdfText(): Promise<void> {
  const pending = await getRepositories().pageText.pending();
  for (const m of pending) if (!queue.includes(m.id)) queue.push(m.id);
  return run();
}

let done: Promise<void> = Promise.resolve();
function run(): Promise<void> {
  if (running) return done;
  running = true;
  done = (async () => {
    try {
      for (let id = queue.shift(); id !== undefined; id = queue.shift()) await indexOne(id);
    } finally {
      running = false;
    }
  })();
  return done;
}

const nextIdle = () => new Promise<void>((resolve) => idle(resolve));

async function indexOne(materialId: string): Promise<void> {
  const repos = getRepositories();
  const material = await repos.materials.get(materialId);
  if (!material || material.kind !== "pdf") return;
  const have = new Set(await repos.pageText.pagesFor(materialId));
  const blob = await repos.materials.getBlob(materialId);
  const range = (n: number) => Array.from({ length: n }, (_, i) => i + 1).filter((p) => !have.has(p));

  let pdf: Awaited<ReturnType<typeof openPdf>>;
  try {
    if (!blob) throw new Error("no file");
    pdf = await openPdf(blob);
  } catch {
    // unreadable: mark every page as read (empty) so it isn't tried again on every load
    await repos.pageText.put(materialId, range(Math.max(1, material.pageCount)).map((page) => ({ page, text: "" })));
    return;
  }
  try {
    const todo = range(pdf.doc.numPages);
    for (let i = 0; i < todo.length; i += CHUNK) {
      await nextIdle();
      const pages = await Promise.all(
        todo.slice(i, i + CHUNK).map(async (page) => ({
          page,
          text: await readPageItems(pdf.doc, page).then(plainPageText, () => ""),
        })),
      );
      await repos.pageText.put(materialId, pages);
    }
  } finally {
    pdf.close();
  }
}
