import { expect, test } from "@playwright/test";
import { seedFreshSemester } from "./helpers";

test("paint a class across three days, then move it", async ({ page }) => {
  await seedFreshSemester(page);
  await page.goto("/schedule");
  await expect(page.getByRole("heading", { name: "Schedule" })).toBeVisible();

  // sweep 09:00–10:00 on Monday
  const monday = page.locator('[data-day="1"]');
  const box = (await monday.boundingBox())!;
  await page.mouse.move(box.x + 40, box.y + 56 * 1); // exactly 09:00 (the grid starts at 08:00, 56 px an hour)
  await page.mouse.down();
  await page.mouse.move(box.x + 40, box.y + 56 * 2, { steps: 6 });
  await page.mouse.up();

  const panel = page.getByRole("dialog", { name: "Add class" });
  await expect(panel).toBeVisible();
  await panel.getByRole("button", { name: "Wednesday" }).click();
  await panel.getByRole("button", { name: "Friday" }).click();
  await panel.getByPlaceholder(/DSA/).fill("DSA");
  await panel.getByRole("group", { name: "Subject" }).getByRole("button").first().click();

  await expect(page.locator("[data-day] [role=button]")).toHaveCount(3);

  // keyboard move: select the Monday class, shift it 15 minutes later
  const first = page.locator('[data-day="1"] [role=button]');
  await first.focus();
  await page.keyboard.press("ArrowDown");
  await expect(first).toHaveAttribute("aria-label", /09:15 to 10:15/);
  await expect(page.locator("[data-day=\"3\"] [role=button]")).toHaveAttribute("aria-label", /09:00 to 10:00/); // the copies stay put

  // survives a reload
  await page.reload();
  await expect(page.locator("[data-day] [role=button]")).toHaveCount(3);
});

test("add an exam and a deadline from ⌘K", async ({ page }) => {
  await seedFreshSemester(page);
  await page.goto("/today");

  await page.keyboard.press("ControlOrMeta+k");
  await page.getByPlaceholder(/Search subjects/).fill("add exam");
  await page.keyboard.press("Enter");
  const exam = page.getByRole("dialog", { name: "Add exam" });
  await expect(exam).toBeVisible();
  await exam.getByRole("button", { name: "Add exam" }).click();
  await expect(exam).toBeHidden();

  await page.keyboard.press("ControlOrMeta+k");
  await page.getByPlaceholder(/Search subjects/).fill("add deadline");
  await page.keyboard.press("Enter");
  const dl = page.getByRole("dialog", { name: "Add deadline" });
  await dl.getByLabel("What’s due").fill("Lab record 4");
  await dl.getByRole("button", { name: "Add deadline" }).click();
  await expect(dl).toBeHidden();

  await page.goto("/schedule");
  await page.getByRole("radio", { name: "Exams" }).click();
  await expect(page.getByRole("button", { name: /Edit Midsem/ })).toBeVisible();
  await page.getByRole("radio", { name: "Deadlines" }).click();
  await expect(page.getByRole("button", { name: "Edit Lab record 4" })).toBeVisible();
});
