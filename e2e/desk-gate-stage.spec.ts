import { expect, test, type Page } from "@playwright/test";

/**
 * The Desk → Gate hand-off, step 2 (docs/v3/LANDING-DESK-GATE.md): "Start your semester" clears
 * the desk, opens the notebook's page into a drafting sheet, draws the gate and fades up its
 * engraving, then goes into the app. No frozen clock: GSAP reads Date.now().
 */
const landing = (page: Page) => page.locator('[data-landing="desk-gate"]');
const stage = (page: Page) => page.locator("[data-semester-stage]");
const opacity = (page: Page, sel: string) => page.locator(sel).first().evaluate((el) => Number(getComputedStyle(el).opacity));

async function open(page: Page, url = "/welcome/desk-gate") {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(url);
  await expect(landing(page)).toHaveAttribute("data-intro", "done", { timeout: 12_000 });
}

test("Start your semester: the sheet opens, the gate is drawn, the stones settle, the 3D gate takes over, then onboarding", async ({ page }) => {
  await open(page, "/welcome/desk-gate?gate=3d");
  await page.getByRole("link", { name: "Start your semester" }).nth(1).click();
  await expect(stage(page)).toBeAttached();
  await expect(page.getByText("Opening your semester")).toBeAttached();
  // the front arch is drawn by about 1.7 s, the engraving is up by 2.5 s
  await expect.poll(() => opacity(page, "[data-arch='0']"), { timeout: 3000 }).toBe(1);
  await expect.poll(() => opacity(page, "[data-stage-poster]"), { timeout: 4000 }).toBeGreaterThan(0.9);
  // the Orbit: four stones, each a part of Cadence, settled over the arch
  await expect(page.locator("[data-stone]")).toHaveCount(4);
  await expect.poll(() => opacity(page, "[data-stone]"), { timeout: 3000 }).toBe(1);
  // the 3D gate fades in over the drawing (WebGL is there in this browser)
  await expect.poll(() => opacity(page, "[data-stage-3d]"), { timeout: 6000 }).toBe(1);
  await page.waitForURL("**/onboarding", { timeout: 10_000 });
});

test("without the 3D gate (?gate=poster), the engraving itself is pushed through the arch", async ({ page }) => {
  await open(page, "/welcome/desk-gate?gate=poster");
  await page.getByRole("link", { name: "Start your semester" }).nth(1).click();
  await expect(stage(page)).toBeAttached();
  await expect(page.locator("[data-stage-3d]")).toHaveCount(0);
  await expect.poll(() => page.locator("[data-stage-sheet]").evaluate((el) => new DOMMatrix(getComputedStyle(el).transform).a), { timeout: 6000 }).toBeGreaterThan(1.5);
  await page.waitForURL("**/onboarding", { timeout: 8000 });
});
