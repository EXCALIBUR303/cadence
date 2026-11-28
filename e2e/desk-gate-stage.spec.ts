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

test("Start your semester: the sheet opens, the gate is drawn, its engraving fades up, then onboarding", async ({ page }) => {
  await open(page);
  await page.getByRole("link", { name: "Start your semester" }).nth(1).click();
  await expect(stage(page)).toBeAttached();
  await expect(page.getByText("Opening your semester")).toBeAttached();
  // the front arch is drawn by about 1.7 s, the engraving is up by 2.5 s
  await expect.poll(() => opacity(page, "[data-arch='0']"), { timeout: 3000 }).toBe(1);
  await expect.poll(() => opacity(page, "[data-stage-poster]"), { timeout: 4000 }).toBeGreaterThan(0.9);
  await page.waitForURL("**/onboarding", { timeout: 8000 });
});

test("the header's button runs the same hand-off, and Esc jumps to its end", async ({ page }) => {
  await open(page);
  await page.getByRole("banner").getByRole("link", { name: "Start your semester" }).click();
  await expect(stage(page)).toBeAttached();
  const t0 = Date.now();
  await page.keyboard.press("Escape");
  await page.waitForURL("**/onboarding", { timeout: 6000 });
  // straight to the end and the iris (about 1.3 s), not the whole 2.5 s drawing first
  expect(Date.now() - t0).toBeLessThan(2400);
});

test("reduced motion: the finished drawing, briefly, then in", async ({ page }) => {
  await open(page, "/welcome/desk-gate?motion=reduced");
  await page.getByRole("link", { name: "Start your semester" }).nth(1).click();
  await expect(stage(page)).toBeAttached();
  await expect.poll(() => opacity(page, "[data-stage-poster]"), { timeout: 1000 }).toBe(1);
  await page.waitForURL("**/onboarding", { timeout: 4000 });
});

test("a device with a semester: Open your semester plays the hand-off into Today", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/dev/pulse?demo=busy&go=/welcome/desk-gate");
  await page.waitForURL("**/welcome/desk-gate", { timeout: 30_000 });
  await expect(landing(page)).toHaveAttribute("data-intro", "done", { timeout: 12_000 });
  await page.getByRole("link", { name: "Open your semester" }).nth(1).click();
  await expect(stage(page)).toBeAttached();
  await page.waitForURL("**/today", { timeout: 8000 });
});
