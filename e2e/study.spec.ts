import { expect, test } from "@playwright/test";
import { seedFreshSemester, uploadFirstPdf } from "./helpers";

test("upload a PDF, study it, link a page from the notes, find the note with ⌘K, and come back to the card", async ({ page }) => {
  await seedFreshSemester(page);
  const card = await uploadFirstPdf(page, "Entropy notes", 60);
  const cardHref = await card.getAttribute("href");

  // thumbnail + page count prove pdf.js read it
  await expect(page.getByText("60 pages").first()).toBeVisible();

  await card.click();
  await page.waitForURL(/\/study\//);

  // virtualized viewer: pages exist, but only a handful at a time
  const pages = page.locator(".pdf-page");
  await expect(pages.first()).toBeVisible({ timeout: 20_000 });
  await expect(page.locator(".pdf-page canvas").first()).toBeVisible({ timeout: 20_000 });
  expect(await pages.count()).toBeLessThan(8);

  // notes: type text, drop a page anchor with @p37
  const notes = page.getByRole("textbox", { name: "Notes" });
  await notes.click();
  await page.keyboard.type("Clausius inequality needs revising ");
  await page.keyboard.type("@p37 ");
  const anchor = page.getByRole("link", { name: "Go to page 37" });
  await expect(anchor).toBeVisible();

  // clicking the anchor jumps the PDF
  await anchor.click();
  await expect(page.getByText(/p\.37 \/ 60/)).toBeVisible({ timeout: 10_000 });

  // notes autosave, then ⌘K finds the text inside them
  await page.waitForTimeout(900);
  await page.keyboard.press("ControlOrMeta+k");
  await page.getByPlaceholder(/Search subjects/).fill("clausius");
  await expect(page.getByText("In your notes")).toBeVisible();
  await page.keyboard.press("Escape");

  // last page is remembered and exiting returns to the same material card
  await page.waitForTimeout(1000);
  await page.mouse.move(400, 10);
  await page.getByRole("button", { name: /^Back to/ }).click();
  await page.waitForURL(/\/subjects\/[^/]+$/);
  const again = page.getByRole("link", { name: "Open Entropy notes" });
  await expect(again).toBeFocused();
  expect(await again.getAttribute("href")).toBe(cardHref);
  await expect(page.getByText(/read to p\.\d+/)).toBeVisible();
});

test("reopening a PDF lands where you left off", async ({ page }) => {
  await seedFreshSemester(page);
  const card = await uploadFirstPdf(page, "Resume me", 40);
  await card.click();
  await page.waitForURL(/\/study\//);
  await expect(page.locator(".pdf-page canvas").first()).toBeVisible({ timeout: 20_000 });
  await page.locator(".pdf-scroller").evaluate((el) => (el.scrollTop = 10 * 941));
  await expect(page.getByText(/p\.1\d \/ 40/)).toBeVisible();
  await page.waitForTimeout(1500); // last page is saved shortly after the page settles
  await page.reload();
  await expect(page.getByText(/p\.(?!1 )\d+ \/ 40/)).toBeVisible({ timeout: 15_000 });
});
