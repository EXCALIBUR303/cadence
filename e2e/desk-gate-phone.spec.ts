import { expect, test, type Page } from "@playwright/test";

/**
 * The square Desk on a phone, and the gallery (docs/v3/LANDING-DESK-GATE.md). Split from
 * desk-gate.spec.ts to stay under the harness's ~30 s per file. No frozen clock: GSAP reads Date.now().
 */
const landing = (page: Page) => page.locator('[data-landing="desk-gate"]');
const done = (page: Page) => expect(landing(page)).toHaveAttribute("data-intro", "done", { timeout: 12_000 });

test("phone: one page, no lamp, no sideways scroll, and the page still turns", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/welcome/desk-gate");
  await done(page);
  await expect(page.getByRole("button", { name: "Desk lamp" })).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  await page.getByRole("button", { name: "Turn the page to this week" }).click();
  await expect(page.locator("[data-stage]").getByText("A sample week")).toBeVisible();
});

test("the gallery offers it as Desk → Gate, apart from the four", async ({ page }) => {
  await page.goto("/dev/landings");
  await page.getByRole("radio", { name: "Desk → Gate", exact: true }).click();
  await expect(page.locator("iframe")).toHaveAttribute("src", "/welcome/desk-gate");
  await expect(page.getByRole("region", { name: "The four, side by side" }).getByRole("listitem")).toHaveCount(4);
});
