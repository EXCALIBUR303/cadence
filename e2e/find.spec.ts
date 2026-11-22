import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { seedFreshSemester, uploadFirstPdf } from "./helpers";

/**
 * Stage 7: ⌘F in a PDF (PLAN_V2 §3.5). A 60-page sample with a phrase only on page 37, and a
 * line on page 12 drawn as two text items with no space between them ("Maxwell's de" + "mon
 * sorts molecules"), so "demon sorts" can only be found by joining two spans.
 */
const axeSource = readFileSync(require.resolve("axe-core/axe.min.js"), "utf8");
const PAGES = 60;
// "Carnot efficiency ..." is prose line 4 of 8, cycled over 18 lines a page: 135 times in 60 pages
const CARNOT = 135;

async function openStudy(page: Page) {
  await seedFreshSemester(page);
  const card = await uploadFirstPdf(page, "Thermo reader", PAGES, {
    12: [["Maxwell's de", "mon sorts molecules"]],
    37: ["The Szilard engine turns information into work."],
  });
  await card.click();
  await page.waitForURL(/\/study\//);
  await expect(page.locator(".pdf-page canvas").first()).toBeVisible({ timeout: 20_000 });
}

const bar = (page: Page) => page.getByRole("search", { name: "Find in this PDF" });
const field = (page: Page) => page.getByRole("searchbox", { name: "Find in PDF" });
const count = (page: Page) => page.locator("#study-pdf-find-count");

test("⌘F finds a phrase on page 37 within a second, and counts a phrase split across two spans", async ({ page }) => {
  await openStudy(page);

  await page.keyboard.press("ControlOrMeta+f");
  await expect(bar(page)).toBeVisible();
  await expect(field(page)).toBeFocused();

  const t0 = Date.now();
  await field(page).fill("szilard ENGINE");
  await expect(count(page)).toHaveAttribute("data-total", "1", { timeout: 1000 });
  const elapsed = Date.now() - t0;
  console.log(`page 37 found ${elapsed} ms after typing started`);
  expect(elapsed).toBeLessThan(1000);
  await expect(count(page)).toHaveAttribute("data-index", "1");
  // the page scrolls to it, and it is painted as the current match
  await expect(page.locator('.pdf-page[data-page="37"] .pdf-find-hit[data-current]').first()).toBeVisible();
  await expect(page.locator('.pdf-page[data-page="37"] .pdf-find-ring').first()).toBeVisible();

  // a phrase that runs across two text-layer spans
  await field(page).fill("demon sorts");
  await expect(count(page)).toHaveAttribute("data-done", "true");
  await expect(count(page)).toHaveAttribute("data-total", "1");
  const p12 = page.locator('.pdf-page[data-page="12"]');
  await expect(p12.locator(".textLayer span", { hasText: /^Maxwell.s de$/ })).toHaveCount(1);
  await expect(p12.locator(".textLayer span", { hasText: /^mon sorts molecules$/ })).toHaveCount(1);
  // one match, painted over both spans
  await expect(p12.locator(".pdf-find-hit")).toHaveCount(2);

  // counts over the whole PDF, ignoring case
  await field(page).fill("CARNOT efficiency");
  await expect(count(page)).toHaveAttribute("data-total", String(CARNOT));
});

test("Enter and Shift+Enter cycle through matches, the magnifier opens the bar, and Esc clears the highlights", async ({ page }) => {
  await openStudy(page);
  await page.mouse.move(400, 10); // the top bar hides while reading
  await page.getByRole("button", { name: "Find in PDF (⌘F)" }).click();
  await expect(field(page)).toBeFocused();

  await field(page).fill("carnot efficiency");
  await expect(count(page)).toHaveAttribute("data-total", String(CARNOT));
  await expect(count(page)).toHaveAttribute("data-index", "1");

  await field(page).press("Enter");
  await expect(count(page)).toHaveAttribute("data-index", "2");
  await field(page).press("Enter");
  await expect(count(page)).toHaveAttribute("data-index", "3");
  await field(page).press("Shift+Enter");
  await expect(count(page)).toHaveAttribute("data-index", "2");
  await field(page).press("Shift+Enter");
  await field(page).press("Shift+Enter"); // wraps from the first to the last
  await expect(count(page)).toHaveAttribute("data-index", String(CARNOT));

  // the current match is on the page in view
  const current = page.locator(".pdf-find-hit[data-current]").first();
  await expect(current).toBeInViewport();

  // Esc closes the bar, fades the highlights out, and gives the PDF back the keyboard
  await field(page).press("Escape");
  await expect(bar(page)).toHaveCount(0);
  await expect(page.locator(".pdf-find-hit")).toHaveCount(0);
  await expect(page.locator(".pdf-scroller")).toBeFocused();

  // ⌘F again opens an empty bar: nothing highlighted until something is typed
  await page.keyboard.press("ControlOrMeta+f");
  await expect(field(page)).toHaveValue("");
  await expect(page.locator(".pdf-find-hit")).toHaveCount(0);
});

test.describe("phone", () => {
  test.use({ viewport: { width: 375, height: 812 }, hasTouch: true });

  test("Find lives in the ⋯ menu, the title keeps its room, and the bar spans the top bar", async ({ page }) => {
    await openStudy(page);
    await page.mouse.move(200, 10);
    await expect(page.getByRole("button", { name: "Find in PDF (⌘F)" })).toHaveCount(0);
    const title = page.locator("header p.truncate");
    expect((await title.boundingBox())!.width).toBeGreaterThan(30);

    await page.getByRole("button", { name: "Study options" }).click();
    await page.getByRole("menuitem", { name: "Find in PDF" }).click();
    await expect(field(page)).toBeFocused();
    const box = (await bar(page).boundingBox())!;
    expect(box.width).toBeGreaterThan(375 - 32);

    await field(page).fill("szilard");
    await expect(count(page)).toHaveAttribute("data-total", "1");
    expect(await page.locator(".study-root").evaluate((el) => el.scrollLeft)).toBe(0);
  });
});

for (const theme of ["light", "dark"] as const) {
  test(`axe: no WCAG A/AA violations with the search open and matches showing (${theme})`, async ({ page }) => {
    await seedFreshSemester(page);
    await page.evaluate((t) => localStorage.setItem("cadence:prefs", JSON.stringify({ theme: t, mode: t, reducedMotion: true })), theme);
    const card = await uploadFirstPdf(page, "A11y find", 12);
    await card.click();
    await page.waitForURL(/\/study\//);
    await expect(page.locator(".pdf-page canvas").first()).toBeVisible({ timeout: 20_000 });
    await page.keyboard.press("ControlOrMeta+f");
    await field(page).fill("entropy");
    await expect(count(page)).toHaveAttribute("data-done", "true");
    await expect(page.locator(".pdf-find-hit").first()).toBeVisible();
    await page.evaluate(axeSource);
    const violations = await page.evaluate(async () => {
      // @ts-expect-error injected above
      const r = await window.axe.run(document, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] } });
      return r.violations.map((v: { id: string; nodes: { html: string }[] }) => `${v.id}: ${v.nodes[0]?.html.slice(0, 160)}`);
    });
    expect(violations).toEqual([]);
  });
}
