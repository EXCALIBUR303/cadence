import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { applyHomography, rectQuad, solveHomography, type Quad } from "../lib/schedule/homography";
import { seedFreshSemester } from "./helpers";
import { SAMPLE_CLASSES, samplePhoto } from "./sample-timetable";

/**
 * Stage 11: reading a timetable photo (PLAN_V2 §3.7). The real OCR runs in the page on the
 * sample timetable photo (the one the Trace e2e uses), aligned onto the grid the way a student
 * would: its printed Mon–Fri × 08:00–18:00 body on the grid's first five columns.
 */
const axeSource = readFileSync(require.resolve("axe-core/axe.min.js"), "utf8");

async function addAlignedPhoto(page: Page) {
  const photo = await samplePhoto(page);
  await page.goto("/schedule");
  await expect(page.getByRole("heading", { name: "Schedule" })).toBeVisible();
  await page.getByLabel("Choose a timetable photo").setInputFiles({ name: "timetable.png", mimeType: "image/png", buffer: photo.buffer });
  await expect(page.getByRole("button", { name: "Done aligning" })).toBeVisible();
  // align it: the body's corners onto the grid's Mon–Fri columns, 08:00–18:00 (the grid shows Mon–Sat)
  const layer = (await page.locator("[data-trace-layer]").boundingBox())!;
  const gridWidth = layer.width;
  const toGrid = solveHomography(photo.body as Quad, rectQuad((gridWidth / 6) * 5, layer.height))!;
  const corners = rectQuad(photo.width, photo.height).map((p) => {
    const g = applyHomography(toGrid, p);
    return { x: g.x / gridWidth, y: g.y / gridWidth };
  });
  await page.evaluate((c) => {
    const key = Object.keys(localStorage).find((k) => k.startsWith("cadence:trace:"))!;
    localStorage.setItem(key, JSON.stringify({ corners: c, opacity: 0.5 }));
  }, corners);
  await page.reload();
  await expect(page.locator("[data-trace-layer] img")).toBeVisible();
}

test("the sample photo: at least 60% of its classes are suggested correctly, the reading is shown, and nothing is written until confirmed", async ({ page }) => {
  test.setTimeout(60_000);
  await seedFreshSemester(page);
  await addAlignedPhoto(page);

  // watch the moment play: the scan line, the progress, the word boxes
  await page.evaluate(() => {
    const seen = { scan: false, boxes: 0, progress: [] as number[] };
    (window as unknown as { __seen: typeof seen }).__seen = seen;
    new MutationObserver(() => {
      if (document.querySelector("[data-scan-line]")) seen.scan = true;
      seen.boxes = Math.max(seen.boxes, document.querySelectorAll("[data-word-box]").length);
      const p = document.querySelector<HTMLElement>("[data-reading-progress]")?.dataset.readingProgress;
      if (p !== undefined && seen.progress[seen.progress.length - 1] !== Number(p)) seen.progress.push(Number(p));
    }).observe(document.body, { subtree: true, childList: true, attributes: true });
  });

  await page.getByRole("button", { name: "Read the photo" }).click();
  await expect(page.getByRole("region", { name: "Read the photo" })).toBeVisible();
  await expect(page.locator("[data-review-row]").first()).toBeVisible({ timeout: 45_000 });

  const rows = await page.locator("[data-review-row]").evaluateAll((els) =>
    els.map((li) => ({
      day: Number((li as HTMLElement).dataset.day),
      start: (li as HTMLElement).dataset.start,
      end: (li as HTMLElement).dataset.end,
      subject: li.querySelector<HTMLSelectElement>("select")?.selectedOptions[0]?.textContent ?? "",
      ticked: li.querySelector<HTMLInputElement>('input[type="checkbox"]')?.checked ?? false,
    })),
  );
  const correct = SAMPLE_CLASSES.filter((c) => rows.some((r) => r.day === c.day && r.start === c.start && r.subject === c.subject && r.ticked));
  // and with the right length too (the two-hour labs are tinted blocks running into the next hour)
  const endOf = (c: (typeof SAMPLE_CLASSES)[number]) => `${String(Number(c.start.slice(0, 2)) + (c.span ?? 1)).padStart(2, "0")}:00`;
  const exact = SAMPLE_CLASSES.filter((c) => rows.some((r) => r.day === c.day && r.start === c.start && r.end === endOf(c) && r.subject === c.subject && r.ticked));
  test.info().annotations.push({ type: "accuracy", description: `${correct.length}/${SAMPLE_CLASSES.length} classes suggested correctly (${exact.length} with the right length too); ${rows.length} rows` });
  console.log(`photo reading: ${correct.length}/${SAMPLE_CLASSES.length} correct, ${exact.length} with the right length, ${rows.length} rows`);
  expect(correct.length / SAMPLE_CLASSES.length).toBeGreaterThanOrEqual(0.6);
  expect(exact.length / SAMPLE_CLASSES.length).toBeGreaterThanOrEqual(0.6);

  const seen = await page.evaluate(() => (window as unknown as { __seen: { scan: boolean; boxes: number; progress: number[] } }).__seen);
  expect(seen.scan).toBe(true);
  expect(seen.boxes).toBeGreaterThan(10);
  expect(seen.progress.some((p) => p > 0 && p < 100)).toBe(true);

  // nothing written yet
  await expect(page.locator("[data-slot-id]")).toHaveCount(0);
  const ticked = rows.filter((r) => r.ticked).length;
  await page.getByRole("button", { name: `Add ${ticked} ${ticked === 1 ? "class" : "classes"}` }).click();
  await expect(page.getByRole("status").filter({ hasText: `Added ${ticked} ${ticked === 1 ? "class" : "classes"} from the photo.` })).toBeVisible();
  await expect(page.locator("[data-slot-id]")).toHaveCount(ticked);
});

test("a missing language file shakes the button and says so", async ({ page }) => {
  await seedFreshSemester(page);
  await addAlignedPhoto(page);
  await page.route("**/ocr/eng.traineddata.gz", (route) => route.fulfill({ status: 404, body: "" }));
  const button = page.getByRole("button", { name: "Read the photo" });
  // sample where the button is drawn, every frame (Motion may play it as a browser animation)
  await button.evaluate((el) => {
    const w = window as unknown as { __shake: number };
    w.__shake = 0;
    const tick = () => {
      const m = new DOMMatrix(getComputedStyle(el).transform);
      const t = getComputedStyle(el).translate;
      const tx = Math.abs(m.m41) + (t && t !== "none" ? Math.abs(parseFloat(t)) : 0);
      w.__shake = Math.max(w.__shake, tx);
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  await button.click();
  await expect(page.getByRole("alert").filter({ hasText: "The English language file for reading photos is missing" })).toBeVisible();
  // one shake, 4 px each way
  await expect.poll(() => page.evaluate(() => (window as unknown as { __shake: number }).__shake)).toBeGreaterThan(3);
  expect(await page.evaluate(() => (window as unknown as { __shake: number }).__shake)).toBeLessThanOrEqual(4.01);
  await expect(page.locator("[data-slot-id]")).toHaveCount(0);
});

for (const theme of ["light", "dark"] as const) {
  test(`axe: no WCAG A/AA violations with the photo's suggestions open (${theme})`, async ({ page }) => {
    test.setTimeout(60_000);
    await seedFreshSemester(page);
    await page.evaluate((t) => localStorage.setItem("cadence:prefs", JSON.stringify({ theme: t, mode: t, reducedMotion: true })), theme);
    await addAlignedPhoto(page);
    await page.getByRole("button", { name: "Read the photo" }).click();
    await expect(page.locator("[data-review-row]").first()).toBeVisible({ timeout: 45_000 });
    await page.evaluate(axeSource);
    const violations = await page.evaluate(async () => {
      // @ts-expect-error injected above
      const r = await window.axe.run(document, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] } });
      return r.violations.map((v: { id: string; nodes: { html: string }[] }) => `${v.id}: ${v.nodes[0]?.html.slice(0, 160)}`);
    });
    expect(violations).toEqual([]);
  });
}
