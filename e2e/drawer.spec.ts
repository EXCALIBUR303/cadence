import { expect, test, type Page } from "@playwright/test";
import { seedFreshSemester, uploadFirstPdf } from "./helpers";

/**
 * Stage 6: the notes drawer in PDF-only layout (PLAN_V2 §3.4). The page counts ProseMirror
 * editors on every DOM change, so "never more than one" covers the whole run, not just the
 * moments the test happens to look.
 */
async function openStudy(page: Page) {
  await seedFreshSemester(page);
  const card = await uploadFirstPdf(page, "Entropy lecture", 40);
  await card.click();
  await page.waitForURL(/\/study\//);
  await expect(page.locator(".pdf-page canvas").first()).toBeVisible({ timeout: 20_000 });
  await page.evaluate(() => {
    const w = window as unknown as { __maxEditors: number };
    w.__maxEditors = document.querySelectorAll(".ProseMirror").length;
    new MutationObserver(() => {
      w.__maxEditors = Math.max(w.__maxEditors, document.querySelectorAll(".ProseMirror").length);
    }).observe(document.body, { childList: true, subtree: true });
  });
}

const maxEditors = (page: Page) => page.evaluate(() => (window as unknown as { __maxEditors: number }).__maxEditors);
const drawer = (page: Page) => page.getByRole("complementary", { name: "Notes" });
const notes = (page: Page) => page.getByRole("textbox", { name: "Notes" });
async function topBar(page: Page, name: RegExp | string) {
  await page.mouse.move(400, 10); // the bar hides while reading
  await page.getByRole("button", { name }).click();
}

test("⌘J opens the drawer in PDF only, typing there survives a switch to split, and there is only ever one editor", async ({ page }) => {
  await openStudy(page);
  await expect(notes(page)).toBeVisible();

  await topBar(page, "PDF only (⌘\\ cycles)");
  await expect(notes(page)).toHaveCount(0); // PDF only, drawer closed: no editor at all

  // ⌘J opens it with the cursor in the notes
  await page.keyboard.press("ControlOrMeta+j");
  await expect(drawer(page)).toBeVisible();
  await expect(notes(page)).toBeFocused();
  // focusing the editor mid-slide must not scroll the Study frame sideways
  expect(await page.locator(".study-root").evaluate((el) => el.scrollLeft)).toBe(0);
  await page.keyboard.type("Carnot cycle, typed in the drawer");

  // ⌘J again closes it and puts focus back on the PDF
  await page.keyboard.press("ControlOrMeta+j");
  await expect(drawer(page)).toBeHidden();
  await expect(page.locator(".pdf-scroller")).toBeFocused();

  // the top-bar button opens it again, with the text still there and the cursor where it was
  await topBar(page, "Notes drawer (⌘J)");
  await expect(page.getByRole("button", { name: "Notes drawer (⌘J)" })).toHaveAttribute("aria-expanded", "true");
  await expect(notes(page)).toContainText("Carnot cycle, typed in the drawer");
  await expect(notes(page)).toBeFocused(); // the editor mounts with the drawer: type once it has the keyboard
  await page.keyboard.type(" and continued");

  // switching to split moves the one editor into the pane: nothing is lost
  await topBar(page, "Split (⌘\\ cycles)");
  await expect(drawer(page)).toHaveCount(0);
  await expect(notes(page)).toContainText("Carnot cycle, typed in the drawer and continued");
  expect(await maxEditors(page)).toBe(1);

  // and it was saved
  await page.waitForTimeout(900);
  await page.reload();
  await expect(notes(page)).toContainText("Carnot cycle, typed in the drawer and continued", { timeout: 20_000 });
});

test("Escape closes the drawer only after the editor's own menus, and the drawer keeps its width", async ({ page }) => {
  await openStudy(page);
  await topBar(page, "PDF only (⌘\\ cycles)");
  await page.keyboard.press("ControlOrMeta+j");
  await expect(notes(page)).toBeFocused();

  // the "/" menu takes the first Escape
  await page.keyboard.type("/");
  const menu = page.getByRole("listbox", { name: "Insert" });
  await expect(menu).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(menu).toBeHidden();
  await expect(drawer(page)).toBeVisible();

  // the next one closes the drawer, back to the PDF
  await page.keyboard.press("Escape");
  await expect(drawer(page)).toBeHidden();
  await expect(page.locator(".pdf-scroller")).toBeFocused();

  // resize from the keyboard; the width is remembered for this PDF
  await page.keyboard.press("ControlOrMeta+j");
  const handle = page.getByRole("separator", { name: /Resize notes/ });
  const before = Number(await handle.getAttribute("aria-valuenow"));
  await handle.focus();
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("ArrowLeft");
  await expect(handle).toHaveAttribute("aria-valuenow", String(before + 48));
  const width = await drawer(page).evaluate((el) => el.getBoundingClientRect().width);

  await page.reload();
  await expect(page.locator(".pdf-page canvas").first()).toBeVisible({ timeout: 20_000 });
  await expect(notes(page)).toHaveCount(0); // PDF only is remembered too
  await page.keyboard.press("ControlOrMeta+j");
  await expect(drawer(page)).toBeVisible();
  await expect(page.getByRole("separator", { name: /Resize notes/ })).toHaveAttribute("aria-valuenow", String(before + 48));
  await expect.poll(() => drawer(page).evaluate((el) => Math.round(el.getBoundingClientRect().width))).toBe(Math.round(width));
});
