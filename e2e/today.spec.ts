import { expect, test } from "@playwright/test";

/** A believable exam-season Today (8 subjects, 3 exams, a timetable, deadlines, PDFs). */
async function seedBusyToday(page: import("@playwright/test").Page) {
  await page.goto("/dev/pulse");
  await page.getByRole("button", { name: "8 subjects · 3 exams" }).click();
  await expect(page.getByText("Seeded: 8 subjects · 3 exams")).toBeVisible();
  await page.goto("/today");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
}

test("a Register row opens its own subject, and unfolds in place", async ({ page }) => {
  await seedBusyToday(page);
  const row = page.locator("ul > li [data-subject]").filter({ has: page.getByRole("link", { name: /^Thermodynamics\./ }) });

  // expand with → from the row's link; units, next class and Resume appear; Esc folds it away
  await row.getByRole("link", { name: /^Thermodynamics\./ }).focus();
  await page.keyboard.press("ArrowRight");
  const details = page.getByRole("region", { name: "Thermodynamics details" });
  await expect(details).toContainText("Unit 5");
  await expect(details.getByRole("link", { name: /Resume/ })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(details).toHaveCount(0);

  // the row goes to that subject's page (not the Subjects list)
  await row.getByRole("link", { name: /^Thermodynamics\./ }).click();
  await expect(page).toHaveURL(/\/subjects\/[0-9a-f-]{8,}$/);
  await expect(page.getByRole("heading", { name: "Thermodynamics" })).toBeVisible();
});

test("skipping a class from the Ribbon greys it out everywhere, and Undo brings it back", async ({ page }) => {
  await seedBusyToday(page);
  const block = page.getByLabel("Today's classes").getByRole("button", { name: /^Signals & Systems/ });
  const arc = page.locator("svg path[role=button][aria-label^='Signals & Systems']");

  await block.click();
  await page.getByRole("button", { name: "Skipping today" }).click();
  await expect(block).toHaveAttribute("aria-label", /skipped/);
  await expect(arc).toHaveAttribute("aria-label", /skipped/); // the Day Dial agrees
  await expect(page.getByText("Skipped. Pulse won’t remind you.")).toBeVisible();

  await page.getByRole("button", { name: "Undo" }).click();
  await expect(block).not.toHaveAttribute("aria-label", /skipped/);
  await expect(arc).not.toHaveAttribute("aria-label", /skipped/);

  // the choice is stored: a skipped class is still skipped after a reload
  await page.keyboard.press("Escape");
  await block.click();
  await page.getByRole("button", { name: "Skipping today" }).click();
  await expect(block).toHaveAttribute("aria-label", /skipped/); // the write has landed before we reload
  await page.reload();
  await expect(page.getByLabel("Today's classes").getByRole("button", { name: /^Signals & Systems/ })).toHaveAttribute("aria-label", /skipped/);
});

test("D and W switch the timeline between Day and Week, but never while typing", async ({ page }) => {
  await seedBusyToday(page);
  await expect(page.getByLabel("Today's classes")).toBeVisible();
  await page.keyboard.press("w");
  await expect(page.getByLabel("This week's classes")).toBeVisible();
  await page.keyboard.press("d");
  await expect(page.getByLabel("Today's classes")).toBeVisible();

  // typing a "w" in the ⌘K search must not flip the view
  await page.keyboard.press("ControlOrMeta+k");
  await page.getByPlaceholder(/Search subjects/).fill("w");
  await expect(page.getByLabel("This week's classes")).toHaveCount(0);
});

test("the exam card steps between exams, and a unit tick jumps to that unit", async ({ page }) => {
  await seedBusyToday(page);
  const card = page.getByRole("region", { name: "Next exam" });
  await expect(card).toContainText("1 of 2");
  await card.getByRole("button", { name: "Next exam" }).click();
  await expect(card).toContainText("2 of 2");
  await page.keyboard.press("ArrowLeft");
  await expect(card).toContainText("1 of 2");
  await card.getByRole("list", { name: /Units for/ }).getByRole("link").nth(4).click();
  await expect(page).toHaveURL(/#unit-/);
});
