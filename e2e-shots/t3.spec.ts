import { chromium, test } from "@playwright/test";

/** Task 3 pictures: a concept stub (light, dark, tablet, phone), the gallery, and the iris mid-way. */
const BASE = process.env.BASE_URL ?? "http://localhost:3101";
const OUT = "docs/v3";

async function open(w: number, h: number, theme: "light" | "dark", phone = false) {
  const browser = await chromium.launch({ channel: "chrome" });
  const ctx = await browser.newContext({ baseURL: BASE, viewport: { width: w, height: h }, deviceScaleFactor: phone ? 2 : 1, isMobile: phone, hasTouch: phone });
  await ctx.addInitScript((t) => localStorage.setItem("cadence:prefs", JSON.stringify({ theme: t, reducedMotion: false, accent: "iris" })), theme);
  const page = await ctx.newPage();
  return { browser, page };
}

test("task 3 shots", async () => {
  for (const [name, w, h, theme, phone] of [
    ["desktop-light", 1440, 900, "light", false],
    ["desktop-dark", 1440, 900, "dark", false],
    ["tablet-light", 834, 1194, "light", false],
    ["phone-light", 390, 844, "light", true],
  ] as const) {
    const { browser, page } = await open(w, h, theme, phone);
    await page.goto("/welcome/gate");
    await page.waitForSelector('[data-intro="done"]', { timeout: 10_000 });
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${OUT}/shots-t3-gate-${name}.png` });
    await browser.close();
  }
  {
    const { browser, page } = await open(1440, 900, "light");
    await page.goto("/dev/landings");
    await page.frameLocator("iframe").locator('[data-intro="done"]').waitFor({ timeout: 10_000 });
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${OUT}/shots-t3-gallery.png` });
    await browser.close();
  }
  {
    const { browser, page } = await open(1440, 900, "light");
    await page.goto("/welcome/blueprint");
    await page.waitForSelector('[data-intro="done"]', { timeout: 10_000 });
    await page.getByRole("link", { name: "Start your semester" }).first().click({ position: { x: 20, y: 10 } });
    await page.waitForTimeout(420);
    await page.screenshot({ path: `${OUT}/shots-t3-iris-midway.png` });
    await browser.close();
  }
});
