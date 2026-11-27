import { chromium, test, type Page } from "@playwright/test";
import { mkdirSync, readdirSync, writeFileSync } from "node:fs";

/**
 * V3 checkpoint 6: the whole app (Today, a read-only day, Subjects, a subject, Schedule in Week,
 * Month and Exams, Analytics, Pulse, Focus) at desktop, tablet and phone, light and dark, on the
 * busy demo with a month of study. Writes docs/v3/cp6/*.png and an index.html. Not a test suite.
 *
 *   npm run build && npx next start -p 3102 &
 *   BASE_URL=http://localhost:3102 npx playwright test -c playwright.shots.config.ts e2e-shots/cp6.spec.ts
 */
const BASE = process.env.BASE_URL ?? "http://localhost:3102";
const OUT = "docs/v3/cp6";
mkdirSync(OUT, { recursive: true });

type Device = "desktop" | "tablet" | "phone";
const SIZE: Record<Device, { width: number; height: number; scale: number }> = {
  // tall windows: a full-page capture would resize the window and restart the chart animations
  desktop: { width: 1440, height: 2300, scale: 1 },
  tablet: { width: 834, height: 2600, scale: 1 },
  phone: { width: 390, height: 4200, scale: 2 },
};
const MATRIX: [Device, "light" | "dark"][] = [["desktop", "light"], ["desktop", "dark"], ["tablet", "light"], ["phone", "light"], ["phone", "dark"]];

for (const [device, theme] of MATRIX) {
  test(`cp6 ${theme}-${device}`, async () => {
    test.setTimeout(240_000);
    const { width, height, scale } = SIZE[device];
    const phone = device === "phone";
    const b = await chromium.launch({ channel: "chrome" });
    const ctx = await b.newContext({ baseURL: BASE, viewport: { width, height }, deviceScaleFactor: scale, isMobile: phone, hasTouch: phone || device === "tablet" });
    await ctx.addInitScript((t) => {
      if (!localStorage.getItem("cadence:prefs")) localStorage.setItem("cadence:prefs", JSON.stringify({ theme: t, reducedMotion: false, accent: "iris" }));
      sessionStorage.setItem("cadence:entrance-played", "1");
    }, theme);
    const page: Page = await ctx.newPage();
    const d = new Date();
    d.setHours(12, 0, 0, 0);
    await page.clock.setFixedTime(d);
    const tag = `${theme}-${device}`;
    const shot = (name: string) => page.screenshot({ path: `${OUT}/${name}-${tag}.png` });
    const step = async (label: string, fn: () => Promise<unknown>) => {
      try {
        await fn();
      } catch (e) {
        console.log(`STEP FAILED [${label}]: ${String((e as Error).message).split("\n").slice(0, 6).join(" | ")}`);
      }
    };
    const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    const visit = async (name: string, path: string, wait: string, settle = 1800) =>
      step(name, async () => {
        await page.goto(path);
        await page.locator(wait).first().waitFor({ timeout: 20_000 });
        await page.waitForTimeout(settle);
        await shot(name);
        const o = await overflow();
        if (o > 0) console.log(`OVERFLOW [${name} ${tag}]: ${o}px`);
      });

    await page.goto("/dev/pulse?demo=busy&history=28&go=/today");
    await page.waitForURL("**/today", { timeout: 30_000 });
    await page.waitForTimeout(2200);
    await shot("today");
    const o = await overflow();
    if (o > 0) console.log(`OVERFLOW [today ${tag}]: ${o}px`);
    const tomorrow = new Date(d.getTime() + 86_400_000);
    const ymd = `${tomorrow.getFullYear()}-${String(tomorrow.getMonth() + 1).padStart(2, "0")}-${String(tomorrow.getDate()).padStart(2, "0")}`;
    await visit("today-tomorrow", `/today?date=${ymd}`, "[data-day-banner]");
    await visit("subjects", "/subjects", "main a[href^='/subjects/']");
    await step("subject", async () => {
      await page.locator("main a[href^='/subjects/']").first().click();
      await page.waitForURL(/\/subjects\/[^/]+$/);
      await page.waitForTimeout(1800);
      await shot("subject");
    });
    await visit("schedule-week", "/schedule", "[data-col-date]");
    await visit("schedule-month", "/schedule?tab=calendar&view=month", "[data-month]");
    await visit("schedule-exams", "/schedule?tab=exams", "main h1");
    await visit("analytics", "/progress", "[data-chart='deadline-load']", 2600);
    await visit("pulse", "/pulse", "[data-pulse-page]");
    await visit("focus", "/focus", "main", 1500);
    await b.close();
  });
}

test("cp6 index", () => {
  const files = readdirSync(OUT).filter((f) => f.endsWith(".png")).sort();
  const names = [...new Set(files.map((f) => f.replace(/-(light|dark)-(desktop|tablet|phone)\.png$/, "")))];
  const rows = names.map((n) => `<section><h2>${n}</h2><div class="row">${files.filter((f) => f.startsWith(`${n}-light-`) || f.startsWith(`${n}-dark-`)).filter((f) => f.replace(/-(light|dark)-(desktop|tablet|phone)\.png$/, "") === n).map((f) => `<figure><img loading="lazy" src="${f}"><figcaption>${f.replace(`${n}-`, "").replace(".png", "")}</figcaption></figure>`).join("")}</div></section>`).join("");
  writeFileSync(`${OUT}/index.html`, `<!doctype html><meta charset="utf-8"><title>V3 checkpoint 6</title><style>body{font:14px system-ui;margin:24px;background:#eee}h2{margin:32px 0 8px}.row{display:flex;gap:16px;align-items:flex-start;flex-wrap:wrap}figure{margin:0}img{max-height:560px;border:1px solid #999;background:#fff}figcaption{color:#555;padding:4px 0}</style><h1>V3 checkpoint 6: the whole app on three devices</h1>${rows}`);
});
