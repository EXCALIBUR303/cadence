import { chromium, test } from "@playwright/test";

/** Task 4 pictures: the Orbit at several moments, final state, dark, phone, reduced motion. */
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

test("task 6 shots", async () => {
  {
    const { browser, page } = await open(1440, 1000, "light");
    const t0 = Date.now();
    await page.goto("/welcome/orbit");
    for (const ms of [700, 1500, 2500, 3400]) {
      await page.waitForTimeout(Math.max(0, ms - (Date.now() - t0)));
      await page.screenshot({ path: `${OUT}/shots-t6-orbit-${ms}ms.png` });
    }
    await page.waitForSelector('[data-intro="done"]', { timeout: 12_000 });
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${OUT}/shots-t6-orbit-desktop-light.png` });
    await browser.close();
  }
  {
    const { browser, page } = await open(1440, 1000, "dark");
    await page.goto("/welcome/orbit");
    await page.waitForSelector('[data-intro="done"]', { timeout: 12_000 });
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${OUT}/shots-t6-orbit-desktop-dark.png` });
    await browser.close();
  }
  {
    const { browser, page } = await open(834, 1194, "light");
    await page.goto("/welcome/orbit");
    await page.waitForSelector('[data-intro="done"]', { timeout: 12_000 });
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${OUT}/shots-t6-orbit-tablet-light.png` });
    await browser.close();
  }
  {
    const { browser, page } = await open(390, 844, "light", { phone: true });
    await page.goto("/welcome/orbit");
    await page.waitForSelector('[data-intro="done"]', { timeout: 12_000 });
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${OUT}/shots-t6-orbit-phone-light.png`, fullPage: false });
    await browser.close();
  }
  {
    const { browser, page } = await open(1440, 1000, "light", { reduced: true });
    await page.goto("/welcome/orbit");
    await page.waitForSelector('[data-intro="done"]', { timeout: 5000 });
    await page.waitForTimeout(500);
    await page.screenshot({ path: `${OUT}/shots-t6-orbit-reduced.png` });
    await browser.close();
  }
  {
    const { browser, page } = await open(1440, 1000, "light");
    await page.goto("/welcome/orbit");
    await page.waitForSelector('[data-intro="done"]', { timeout: 12_000 });
    const box = (await page.locator("[data-orbit-stage]").boundingBox())!;
    await page.mouse.move(box.x + 8, box.y + 8);
    await page.waitForTimeout(1300);
    await page.locator("[data-orbit-module='subjects']").hover();
    await page.waitForTimeout(500);
    await page.screenshot({ path: `${OUT}/shots-t6-orbit-hover.png` });
    await page.locator("[data-orbit-module='subjects']").click();
    await page.waitForTimeout(260);
    await page.screenshot({ path: `${OUT}/shots-t6-orbit-select-midway.png` });
    await browser.close();
  }
});
