import { expect, test, type Page } from "@playwright/test";

/**
 * The dev page is in every build, and seeding replaces everything on the device. A link alone
 * may seed only an empty device; with data present it asks first (hold to confirm), and `go`
 * only ever leads to a page of this site.
 */
const hold = async (page: Page, name: string) => {
  await page.getByRole("button", { name }).focus();
  await page.keyboard.down(" ");
  await page.waitForTimeout(1300);
  await page.keyboard.up(" ");
};
const subjectCards = (page: Page) => page.locator('main a[href^="/subjects/"]');

test("a demo link never leaves the site: an outside ?go= falls back to Today", async ({ page }) => {
  await page.goto("/dev/pulse?demo=busy&go=https%3A%2F%2Fexample.com");
  await page.waitForURL("**/today", { timeout: 30_000 });
  expect(new URL(page.url()).hostname).toBe("localhost"); // still on this server
  expect(page.url()).not.toContain("example.com");
});

test("a demo link on a device with data asks first; Keep my data leaves it alone", async ({ page }) => {
  await page.goto("/dev/pulse");
  await page.getByRole("button", { name: "1 subject · no exams" }).click();
  await expect(page.getByText("Seeded: 1 subject · no exams")).toBeVisible();

  await page.goto("/dev/pulse?demo=busy&go=/subjects");
  const ask = page.getByRole("alertdialog", { name: "Replace your data with the demo?" });
  await expect(ask).toBeVisible();
  await page.waitForTimeout(800);
  expect(new URL(page.url()).pathname).toBe("/dev/pulse"); // nothing ran, nothing moved
  await ask.getByRole("button", { name: "Keep my data" }).click();
  await page.waitForURL("**/today");
  await page.goto("/subjects");
  await expect(subjectCards(page)).toHaveCount(1);
});

test("holding to confirm replaces the data and goes on", async ({ page }) => {
  await page.goto("/dev/pulse");
  await page.getByRole("button", { name: "1 subject · no exams" }).click();
  await expect(page.getByText("Seeded: 1 subject · no exams")).toBeVisible();

  await page.goto("/dev/pulse?demo=busy&go=/subjects");
  await expect(page.getByRole("alertdialog")).toBeVisible();
  await hold(page, "Hold to replace my data");
  await page.waitForURL("**/subjects", { timeout: 30_000 });
  await expect(subjectCards(page)).toHaveCount(8);
});

test("Wipe all data needs a hold: a click does nothing", async ({ page }) => {
  await page.goto("/dev/pulse");
  await page.getByRole("button", { name: "1 subject · no exams" }).click();
  await expect(page.getByText("Seeded: 1 subject · no exams")).toBeVisible();
  await page.getByRole("button", { name: "Hold to wipe all data" }).click();
  await page.waitForTimeout(1500);
  await expect(page.getByText("Wiped", { exact: true })).toHaveCount(0);
  await hold(page, "Hold to wipe all data");
  await expect(page.getByText("Wiped", { exact: true })).toBeVisible();
});
