import { chromium, test } from "@playwright/test";

/** Task 8 pictures: /dev/charts in light, dark and on a phone. */
test("task 8 shots", async () => {
  const b = await chromium.launch({ channel: "chrome" });
  for (const [name, w, h, theme, phone] of [["light", 1440, 1000, "light", false], ["dark", 1440, 1000, "dark", false], ["phone", 390, 844, "light", true]] as const) {
    const ctx = await b.newContext({ baseURL: "http://localhost:3101", viewport: { width: w, height: h }, deviceScaleFactor: phone ? 2 : 1, isMobile: phone, hasTouch: phone });
    await ctx.addInitScript((t) => localStorage.setItem("cadence:prefs", JSON.stringify({ theme: t, reducedMotion: false, accent: "iris" })), theme);
    const p = await ctx.newPage();
    await p.goto("/dev/charts");
    await p.waitForTimeout(1800);
    await p.screenshot({ path: `docs/v3/shots-t8-charts-${name}.png`, fullPage: !phone });
    await ctx.close();
  }
  await b.close();
});
