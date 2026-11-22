import { expect, test, type Page } from "@playwright/test";
import { seedFreshSemester, uploadFirstPdf } from "./helpers";

/**
 * Stage 7b: ⌘K over the text of PDFs (PLAN_V2 §3.5). The text is stored when a PDF is added
 * (in the background) and backfilled for PDFs that don't have it. A hit opens Study on its page
 * with ⌘F already looking for the words.
 */
async function upload(page: Page) {
  await seedFreshSemester(page);
  await uploadFirstPdf(page, "Thermo reader", 60, {
    12: [["Maxwell's de", "mon sorts molecules"]],
    37: ["The Szilard engine turns information into work."],
  });
}

const palette = (page: Page) => page.getByRole("dialog", { name: "Command palette" });
const pdfGroup = (page: Page) => palette(page).getByRole("group", { name: "In your PDFs" });

/** Open ⌘K and search, retrying while the PDF's text is still being read in the background. */
async function searchPdfs(page: Page, query: string, pageLabel: string) {
  await expect(async () => {
    if (await palette(page).isVisible()) await page.keyboard.press("Escape");
    await expect(palette(page)).toBeHidden();
    await page.keyboard.press("ControlOrMeta+k");
    await palette(page).getByRole("combobox").fill(query);
    await expect(pdfGroup(page).getByRole("option").filter({ hasText: pageLabel })).toBeVisible({ timeout: 1500 });
  }).toPass({ timeout: 20_000 });
  return pdfGroup(page).getByRole("option").filter({ hasText: pageLabel });
}

test("⌘K finds a phrase inside a PDF; Enter opens Study on that page with ⌘F on the match", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  await upload(page);

  const hit = await searchPdfs(page, "szilard engine", "p. 37");
  await expect(hit).toContainText("Thermo reader");
  await expect(hit).toContainText("Szilard engine"); // the excerpt
  // record which view-transition pictures animate: the PDF's title should fly as its own group
  await page.evaluate(() => {
    const w = window as unknown as { __vt: Set<string> };
    w.__vt = new Set();
    const t0 = performance.now();
    const loop = () => {
      for (const a of document.getAnimations()) {
        const pe = (a.effect as KeyframeEffect | null)?.pseudoElement;
        if (pe) w.__vt.add(pe);
      }
      if (performance.now() - t0 < 2000) requestAnimationFrame(loop);
    };
    loop();
  });
  await hit.click();

  await page.waitForURL(/\/study\//);
  await expect(palette(page)).toBeHidden();
  const field = page.getByRole("searchbox", { name: "Find in PDF" });
  await expect(field).toHaveValue("szilard engine");
  const count = page.locator("#study-pdf-find-count");
  await expect(count).toHaveAttribute("data-total", "1");
  await expect(count).toHaveAttribute("data-index", "1");
  await expect(page.locator('.pdf-page[data-page="37"] .pdf-find-hit[data-current]').first()).toBeInViewport();
  await expect(page.locator('.pdf-page[data-page="37"] .pdf-find-ring').first()).toBeVisible();
  const flown = await page.evaluate(() => [...(window as unknown as { __vt: Set<string> }).__vt]);
  expect(flown.some((n) => /view-transition-group\(study-.+-title\)/.test(n)), flown.join(", ")).toBe(true);

  // ⌘K again, on the PDF that's already open: no navigation, it jumps and searches the new words
  const other = await searchPdfs(page, "demon sorts", "p. 12");
  await other.click();
  await expect(palette(page)).toBeHidden();
  await expect(field).toHaveValue("demon sorts");
  await expect(count).toHaveAttribute("data-total", "1");
  await expect(page.locator('.pdf-page[data-page="12"] .pdf-find-hit[data-current]').first()).toBeInViewport();

  // the title flight shares one name between two screens: a duplicate would have aborted it loudly
  expect(errors.filter((e) => /view.?transition|duplicate/i.test(e))).toEqual([]);
});

test("a PDF without stored text (added before this, or restored from an older backup) is read in the background", async ({ page }) => {
  await upload(page);
  await searchPdfs(page, "szilard engine", "p. 37");
  await page.keyboard.press("Escape");

  // forget every page's text, as a v1 database or backup would have none
  await page.evaluate(
    () =>
      new Promise<void>((resolve, reject) => {
        const req = indexedDB.open("cadence");
        req.onsuccess = () => {
          const tx = req.result.transaction("pageText", "readwrite");
          tx.objectStore("pageText").clear();
          tx.oncomplete = () => (req.result.close(), resolve());
          tx.onerror = () => reject(tx.error);
        };
        req.onerror = () => reject(req.error);
      }),
  );
  await page.reload();
  await page.keyboard.press("ControlOrMeta+k");
  await palette(page).getByRole("combobox").fill("szilard engine");
  await expect(pdfGroup(page)).toHaveCount(0); // gone for now
  await page.keyboard.press("Escape");

  // the backfill starts a few seconds after load and reads it all again
  const hit = await searchPdfs(page, "szilard engine", "p. 37");
  await expect(hit).toBeVisible();
});
