import { chromium, test } from "@playwright/test";

/** Task 9 pictures: Today on the busy demo with 28 days of history, and another day read-only. */
const BASE = process.env.BASE_URL ?? "http://localhost:3101";
const SIZE = { desktop: { width: 1440, height: 900, scale: 1 }, tablet: { width: 834, height: 1112, scale: 1 }, phone: { width: 390, height: 844, scale: 2 } } as const;

test("task 9 shots", async () => {
  test.setTimeout(240_000);
  const b = await chromium.launch({ channel: "chrome" });
  for (const [device, theme] of [["desktop", "light"], ["desktop", "dark"], ["tablet", "light"], ["phone", "light"], ["phone", "dark"]] as const) {
    const { width, height, scale } = SIZE[device];
    const phone = device === "phone";
    const ctx = await b.newContext({ baseURL: BASE, viewport: { width, height }, deviceScaleFactor: scale, isMobile: phone, hasTouch: phone || device === "tablet" });
    await ctx.addInitScript((t) => {
      if (!localStorage.getItem("cadence:prefs")) localStorage.setItem("cadence:prefs", JSON.stringify({ theme: t, reducedMotion: false, accent: "iris" }));
      sessionStorage.setItem("cadence:entrance-played", "1");
    }, theme);
    const page = await ctx.newPage();
    const d = new Date();
    d.setHours(15, 0, 0, 0);
    await page.clock.setFixedTime(d);
    await page.goto("/dev/pulse?demo=busy&history=28&go=/today");
    await page.waitForURL("**/today", { timeout: 30_000 });
    await page.waitForTimeout(1800);
    await page.screenshot({ path: `docs/v3/shots-t9-today-${device}-${theme}.png`, fullPage: true });
    if (device !== "tablet") {
      await page.goto("/today?date=" + new Date(d.getTime() + 2 * 86400000).toISOString().slice(0, 10));
      await page.waitForTimeout(3000);
      await page.screenshot({ path: `docs/v3/shots-t9-date-${device}-${theme}.png`, fullPage: true });
    }
    await ctx.close();
  }
  await b.close();
});
