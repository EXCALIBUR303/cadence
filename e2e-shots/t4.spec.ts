import { chromium, test } from "@playwright/test";

/** Task 4 pictures: the Blueprint at several moments, final state, dark, phone, reduced motion. */
const BASE = process.env.BASE_URL ?? "http://localhost:3101";
const OUT = "docs/v3";

async function open(w: number, h: number, theme: "light" | "dark", opts: { phone?: boolean; reduced?: boolean } = {}) {
  const browser = await chromium.launch({ channel: "chrome" });
  const ctx = await browser.newContext({ baseURL: BASE, viewport: { width: w, height: h }, deviceScaleFactor: opts.phone ? 2 : 1, isMobile: !!opts.phone, hasTouch: !!opts.phone, reducedMotion: opts.reduced ? "reduce" : "no-preference" });
  await ctx.addInitScript((t) => localStorage.setItem("cadence:prefs", JSON.stringify({ theme: t, reducedMotion: false, accent: "iris" })), theme);
  const page = await ctx.newPage();
  page.on("pageerror", (e) => console.log("PAGEERROR", String(e).slice(0, 300)));
  return { browser, page };
}

test("task 4 shots", async () => {
  {
    const { browser, page } = await open(1440, 1000, "light");
    const t0 = Date.now();
    await page.goto("/welcome/blueprint");
    for (const ms of [700, 1500, 2500, 3400]) {
      await page.waitForTimeout(Math.max(0, ms - (Date.now() - t0)));
      await page.screenshot({ path: `${OUT}/shots-t4-blueprint-${ms}ms.png` });
    }
    await page.waitForSelector('[data-intro="done"]', { timeout: 12_000 });
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${OUT}/shots-t4-blueprint-desktop-light.png` });
    await browser.close();
  }
  {
    const { browser, page } = await open(1440, 1000, "dark");
    await page.goto("/welcome/blueprint");
    await page.waitForSelector('[data-intro="done"]', { timeout: 12_000 });
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${OUT}/shots-t4-blueprint-desktop-dark.png` });
    await browser.close();
  }
  {
    const { browser, page } = await open(834, 1194, "light");
    await page.goto("/welcome/blueprint");
    await page.waitForSelector('[data-intro="done"]', { timeout: 12_000 });
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${OUT}/shots-t4-blueprint-tablet-light.png` });
    await browser.close();
  }
  {
    const { browser, page } = await open(390, 844, "light", { phone: true });
    await page.goto("/welcome/blueprint");
    await page.waitForSelector('[data-intro="done"]', { timeout: 12_000 });
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${OUT}/shots-t4-blueprint-phone-light.png`, fullPage: false });
    await browser.close();
  }
  {
    const { browser, page } = await open(1440, 1000, "light", { reduced: true });
    await page.goto("/welcome/blueprint");
    await page.waitForSelector('[data-intro="done"]', { timeout: 5000 });
    await page.waitForTimeout(500);
    await page.screenshot({ path: `${OUT}/shots-t4-blueprint-reduced.png` });
    await browser.close();
  }
});
