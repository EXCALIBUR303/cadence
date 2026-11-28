import { expect, test, type Page } from "@playwright/test";

/**
 * The Desk → Gate hand-off (the rest; split from desk-gate-stage.spec.ts to stay under the harness's ~30 s per file), step 2 (docs/v3/LANDING-DESK-GATE.md): "Start your semester" clears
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
  await page.waitForURL("**/today", { timeout: 10_000 });
});

test("budget: the page's own JavaScript before the 3D gate is under 60 KB compressed", async ({ browser }) => {
  // reduced motion never fetches the 3D chunk, so this is what the desk itself costs
  const sizes = async (path: string) => {
    const ctx = await browser.newContext();
    const p = await ctx.newPage();
    const loaded = new Map<string, number>();
    p.on("requestfinished", async (req) => {
      if (req.resourceType() === "script") loaded.set(req.url(), (await req.sizes()).responseBodySize);
    });
    await p.goto(path, { waitUntil: "networkidle" });
    await p.waitForTimeout(1500);
    await ctx.close();
    return loaded;
  };
  const base = await sizes("/welcome/v2"); // the V2 landing: the baseline these budgets were set against
  const desk = await sizes("/welcome/desk-gate?motion=reduced");
  let own = 0;
  for (const [u, s] of desk) if (!base.has(u)) own += s;
  console.log(`BUDGET desk-gate ${(own / 1024).toFixed(1)} KB`);
  expect(own, `the desk adds ${(own / 1024).toFixed(1)} KB`).toBeLessThanOrEqual(60 * 1024);
});
