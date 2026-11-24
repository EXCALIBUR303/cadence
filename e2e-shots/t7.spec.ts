import { chromium, test } from "@playwright/test";

/** Task 7 pictures: the Campus Gate in light and dusk, tablet, phone, the poster, reduced motion, and the dolly through the arch. */
const BASE = process.env.BASE_URL ?? "http://localhost:3101";
const OUT = "docs/v3";
const GPU = ["--use-gl=angle", "--use-angle=metal", "--enable-gpu"];

async function open(w: number, h: number, theme: "light" | "dark", o: { phone?: boolean; reduced?: boolean } = {}) {
  const browser = await chromium.launch({ channel: "chrome", args: GPU });
  const ctx = await browser.newContext({ baseURL: BASE, viewport: { width: w, height: h }, deviceScaleFactor: o.phone ? 2 : 1, isMobile: !!o.phone, hasTouch: !!o.phone, reducedMotion: o.reduced ? "reduce" : "no-preference" });
  await ctx.addInitScript((t) => localStorage.setItem("cadence:prefs", JSON.stringify({ theme: t, reducedMotion: false, accent: "iris" })), theme);
  const page = await ctx.newPage();
  page.on("pageerror", (e) => console.log("PAGEERROR", String(e).slice(0, 200)));
  return { browser, page };
}

test("task 7 shots", async () => {
  {
    const { browser, page } = await open(1440, 900, "light");
    await page.goto("/welcome/gate?gate=3d");
    await page.waitForTimeout(450);
    await page.screenshot({ path: `${OUT}/shots-t7-gate-poster-first.png` });
    await page.waitForTimeout(1200);
    await page.screenshot({ path: `${OUT}/shots-t7-gate-fading-in.png` });
    await page.waitForSelector('[data-intro="done"]', { timeout: 12_000 });
    await page.waitForTimeout(1500);
    await page.screenshot({ path: `${OUT}/shots-t7-gate-desktop-light.png` });
    await page.getByRole("link", { name: "Enter", exact: true }).click();
    await page.waitForTimeout(750);
    await page.screenshot({ path: `${OUT}/shots-t7-gate-dolly-midway.png` });
    await browser.close();
  }
  for (const [name, w, h, theme, o] of [
    ["desktop-dark", 1440, 900, "dark", {}],
    ["tablet-light", 834, 1194, "light", {}],
    ["phone-light", 390, 844, "light", { phone: true }],
    ["reduced", 1440, 900, "light", { reduced: true }],
  ] as const) {
    const { browser, page } = await open(w, h, theme, o);
    await page.goto("/welcome/gate?gate=3d");
    await page.waitForSelector('[data-intro="done"]', { timeout: 12_000 });
    await page.waitForTimeout(2500);
    await page.screenshot({ path: `${OUT}/shots-t7-gate-${name}.png` });
    await browser.close();
  }
  {
    const { browser, page } = await open(1440, 900, "light");
    await page.goto("/welcome/gate?gate=poster");
    await page.waitForSelector('[data-intro="done"]', { timeout: 12_000 });
    await page.waitForTimeout(500);
    await page.screenshot({ path: `${OUT}/shots-t7-gate-poster.png` });
    await browser.close();
  }
});
