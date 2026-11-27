import { chromium, test } from "@playwright/test";

/** Task 11 pictures: /progress on the busy demo with 28 days of study. */
const BASE = process.env.BASE_URL ?? "http://localhost:3101";
const SIZE = { desktop: { width: 1440, height: 900, scale: 1 }, tablet: { width: 834, height: 1112, scale: 1 }, phone: { width: 390, height: 844, scale: 2 } } as const;

test("task 11 shots", async () => {
  test.setTimeout(200_000);
  const b = await chromium.launch({ channel: "chrome" });
  for (const [device, theme] of [["desktop", "light"], ["desktop", "dark"], ["tablet", "light"], ["phone", "light"]] as const) {
    const { width, scale } = SIZE[device];
    // a tall window from the start: a full-page capture would resize it and restart the chart animations
    const height = device === "phone" ? 5200 : 2100;
    const phone = device === "phone";
    const ctx = await b.newContext({ baseURL: BASE, viewport: { width, height }, deviceScaleFactor: scale, isMobile: phone, hasTouch: phone || device === "tablet" });
    await ctx.addInitScript((t) => {
      if (!localStorage.getItem("cadence:prefs")) localStorage.setItem("cadence:prefs", JSON.stringify({ theme: t, reducedMotion: false, accent: "iris" }));
      sessionStorage.setItem("cadence:entrance-played", "1");
    }, theme);
    const page = await ctx.newPage();
    const d = new Date();
    d.setHours(15, 0, 0, 0);
    await page.goto("/dev/pulse?demo=busy&history=28&go=/progress");
    await page.waitForURL("**/progress", { timeout: 30_000 });
    await page.locator("[data-chart='deadline-load']").waitFor();
    await page.waitForTimeout(2200);
    await page.screenshot({ path: `docs/v3/shots-t11-progress-${device}-${theme}.png`, fullPage: false });
    await ctx.close();
  }
  await b.close();
});
