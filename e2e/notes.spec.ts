import { expect, test, type Page } from "@playwright/test";
import { seedFreshSemester, uploadFirstPdf } from "./helpers";

/**
 * Stage 5: the subject notes page (/subjects/[id]/notes) and cross-PDF anchors. One PDF
 * ("Entropy lecture", 60 pages) is uploaded into the first subject.
 */
async function openNotes(page: Page) {
  await seedFreshSemester(page);
  await uploadFirstPdf(page, "Entropy lecture", 60);
  await page.getByRole("link", { name: "Subject notes" }).click();
  await page.waitForURL(/\/subjects\/[^/]+\/notes$/);
  const editor = page.getByRole("textbox", { name: /^Notes for / });
  await expect(editor).toBeVisible();
  return editor;
}

const saved = (page: Page) => expect(page.locator('[data-save="saved"]')).toBeVisible();

test("notes typed on the subject page survive a reload and ⌘K finds them", async ({ page }) => {
  const editor = await openNotes(page);
  const notesUrl = page.url();
  await editor.click();
  await page.keyboard.type("Carnot efficiency is the upper bound");
  await saved(page);

  await page.reload();
  await expect(page.getByRole("textbox", { name: /^Notes for / })).toContainText("Carnot efficiency is the upper bound");

  // from anywhere: ⌘K → the text → the notes page
  await page.goto("/today");
  await page.keyboard.press("ControlOrMeta+k");
  await page.getByPlaceholder(/Search subjects/).fill("carnot");
  await expect(page.getByText("In your notes")).toBeVisible();
  await expect(page.getByRole("option", { name: /^Notes: .*Carnot/ })).toBeVisible();
  await page.keyboard.press("Enter");
  await page.waitForURL(notesUrl);
  await expect(page.getByRole("textbox", { name: /^Notes for / })).toContainText("Carnot");
});

test("an @ anchor to a PDF opens Study Mode at that page, Back returns to the notes, and a second anchor reuses the open PDF", async ({ page }) => {
  const editor = await openNotes(page);
  const notesUrl = page.url();
  await editor.click();
  await page.keyboard.type("Clausius, see ");
  await page.keyboard.type("@entropy p37");
  const menu = page.getByRole("listbox", { name: "Link a PDF page" });
  await expect(menu.getByRole("option", { name: /Entropy lecture.*p\.37/ })).toHaveAttribute("aria-selected", "true");
  await page.keyboard.press("Enter");
  await expect(menu).toBeHidden();
  const anchor = editor.getByRole("link", { name: "Entropy lecture · p.37, open in Study Mode" });
  await expect(anchor).toHaveText("↗ Entropy lecture · p.37");
  // the side list shows the linked page under its PDF
  await expect(page.getByRole("button", { name: "p.37 of Entropy lecture, open in Study Mode" })).toBeVisible();

  await anchor.click();
  await page.waitForURL(/\/study\//);
  await expect(page.getByText(/p\.37 \/ 60/)).toBeVisible({ timeout: 15_000 });

  // Back goes to the notes it came from, not to the subject page
  await page.mouse.move(400, 10);
  await page.getByRole("button", { name: /^Back to/ }).click();
  await page.waitForURL(notesUrl);

  // the / menu offers the same thing; this time page 5, and the Study route is already alive
  await editor.click();
  await page.keyboard.press("End");
  await page.keyboard.type(" and /link");
  await page.getByRole("listbox", { name: "Insert" }).getByRole("option", { name: /Link a PDF page/ }).click();
  await page.keyboard.type("p5");
  await page.keyboard.press("Enter");
  await editor.getByRole("link", { name: "Entropy lecture · p.5, open in Study Mode" }).click();
  await page.waitForURL(/\/study\//);
  await expect(page.getByText(/p\.5 \/ 60/)).toBeVisible({ timeout: 15_000 });
});
