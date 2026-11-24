import { chromium, test } from "@playwright/test";

/** Task 10 / checkpoint 5 pictures: Today with the Focus tile, and /focus idle, running and after a block. */
const BASE = process.env.BASE_URL ?? "http://localhost:3101";
const SIZE = { desktop: { width: 1440, height: 900, scale: 1 }, tablet: { width: 834, height: 1112, scale: 1 }, phone: { width: 390, height: 844, scale: 2 } } as const;

test("task 10 shots", async () => {
  test.setTimeout(300_000);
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
    await page.locator("[data-tile='tasks']").waitFor();
    await page.waitForTimeout(1800);
    const tag = `${device}-${theme}`;
    await page.screenshot({ path: `docs/v3/shots-t10-today-${tag}.png`, fullPage: true });
    await page.goto("/focus");
    await page.locator("[data-focus-screen]").waitFor();
    await page.waitForTimeout(1200);
    await page.screenshot({ path: `docs/v3/shots-t10-focus-idle-${tag}.png` });
    await page.clock.install({ time: d });
    await page.getByRole("button", { name: "Start", exact: true }).click();
    await page.clock.fastForward(9 * 60_000 + 20_000);
    await page.waitForTimeout(600);
    await page.screenshot({ path: `docs/v3/shots-t10-focus-running-${tag}.png` });
    await page.clock.fastForward(16 * 60_000);
    await page.locator("[data-ink-check]").waitFor();
    await page.waitForTimeout(1200);
    await page.screenshot({ path: `docs/v3/shots-t10-focus-done-${tag}.png` });
    await ctx.close();
  }
  await b.close();
});
