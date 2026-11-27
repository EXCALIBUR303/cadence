import { expect, test } from "@playwright/test";
import { smallTargets } from "./responsive-lib";
import { fixClock } from "./helpers";

/** V3 task 14: Study's chrome and layout on touch widths (no viewer changes): no sideways scroll, 44 px controls. */
for (const width of [390, 834]) {
  test(`Study at ${width}px: no sideways scroll and 44 px chrome`, async ({ browser }) => {
    test.setTimeout(80_000);
    const ctx = await browser.newContext({ viewport: { width, height: 900 }, isMobile: width < 768, hasTouch: true, baseURL: "http://localhost:3102" });
    await ctx.addInitScript(() => {
      localStorage.setItem("cadence:prefs", JSON.stringify({ theme: "light", reducedMotion: true, accent: "iris" }));
      sessionStorage.setItem("cadence:entrance-played", "1");
    });
    const page = await ctx.newPage();
    await fixClock(page, 12);
    await page.goto("/dev/pulse?demo=study");
    await page.waitForURL(/\/study\//, { timeout: 30_000 });
    await expect(page.locator(".pdf-page canvas").first()).toBeVisible({ timeout: 25_000 });
    await page.waitForTimeout(800);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
    // the PDF's own pages and text layer are the viewer (unchanged); the chrome around it is what is held to 44 px
    const small = (await smallTargets(page)).filter((s) => !/textarea|\.pdf-page|\[Page \d+\]/.test(s));
    await ctx.close();
    expect(small).toEqual([]);
  });
}
