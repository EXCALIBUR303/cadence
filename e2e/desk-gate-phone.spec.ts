import { expect, test, type Page } from "@playwright/test";
import { format } from "date-fns";

/**
 * The production landing being built: the square Desk (docs/v3/LANDING-DESK-GATE.md, step 1): the phone and the gallery, split from desk-gate.spec.ts to stay under the harness's ~30 s per file.
 * No frozen clock where the intro must play: GSAP reads Date.now() and would never advance.
 */
const landing = (page: Page) => page.locator('[data-landing="desk-gate"]');
const done = (page: Page) => expect(landing(page)).toHaveAttribute("data-intro", "done", { timeout: 12_000 });

/** the rotation of an element's transform, in degrees (0 for none) */
const rotation = (page: Page, sel: string) =>
  page.locator(sel).evaluate((el) => {
    const t = getComputedStyle(el).transform;
    if (t === "none") return 0;
    const [a, b] = t.match(/matrix\(([^)]+)\)/)![1].split(",").map(Number);
    return Math.round(Math.atan2(b, a) * (180 / Math.PI) * 100) / 100;
  });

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
