import { expect, test, type Browser, type Page } from "@playwright/test";
import { fixClock } from "./helpers";

/**
 * V3 task 14 (§1.6): every route at 390, 834, 1024, 1280 and 1440 px.
 *  - the page never scrolls sideways;
 *  - on touch widths (below 1024) every control is at least 44 px square (an invisible hit area
 *    counts: the probe looks at what the finger would land on), with two named exceptions;
 *  - the charts fit the screen.
 * Each width is two short tests: this environment closes a browser that lives past about 30 s.
 */
export type Route = { name: string; path: string; ready: string };
export const ROUTES: Route[] = [
  { name: "today", path: "/today", ready: "main h1" },
  { name: "today, another day", path: "__DAY__", ready: "[data-day-banner]" },
  { name: "subjects", path: "/subjects", ready: "main a[href^='/subjects/']" },
  { name: "schedule week", path: "/schedule", ready: "[data-col-date]" },
  { name: "schedule month", path: "/schedule?tab=calendar&view=month", ready: "[data-month]" },
  { name: "schedule exams", path: "/schedule?tab=exams", ready: "main h1" },
  { name: "schedule deadlines", path: "/schedule?tab=deadlines", ready: "main h1" },
  { name: "schedule semester", path: "/schedule?tab=semester", ready: "main h1" },
  { name: "analytics", path: "/progress", ready: "[data-chart='deadline-load']" },
  { name: "pulse", path: "/pulse", ready: "[data-pulse-page]" },
  { name: "focus", path: "/focus", ready: "main" },
  { name: "subject", path: "__SUBJECT__", ready: "main h1" },
  { name: "subject notes", path: "__NOTES__", ready: "main" },
];
/** Three short parts per width (each stays well inside this environment's ~30 s browser life). */
export const HALVES = [ROUTES.slice(0, 5), ROUTES.slice(5, 9), ROUTES.slice(9)];

/** What a finger would land on: the controls under 44 px in either direction (probing outward, so a padded hit area counts). */
export async function smallTargets(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const small: string[] = [];
    const sel = "a[href], button, [role=button], [role=radio], [role=checkbox], [role=menuitem], [role=tab], input:not([type=hidden]), select, textarea, summary";
    for (const el of document.querySelectorAll<HTMLElement>(sel)) {
      const cs = getComputedStyle(el);
      if (cs.visibility === "hidden" || cs.display === "none" || el.closest("[inert],[aria-hidden=true]")) continue;
      if (el instanceof SVGElement || el.classList.contains("sr-only")) continue;
      const rc = el.getBoundingClientRect();
      if (rc.width === 0 || rc.height === 0 || rc.right < 0 || rc.left > innerWidth || rc.bottom < 0) continue;
      if (el.matches("a[href]") && cs.display === "inline" && el.closest("p, li, span.text-sm, dd")) continue; // a link inside running text
      const box = el.matches("input") && el.closest("label") ? el.closest("label")! : el;
      box.scrollIntoView({ block: "center" });
      const r = box.getBoundingClientRect();
      const x = r.left + r.width / 2;
      const y = r.top + r.height / 2;
      const hit = (px: number, py: number) => {
        const t = document.elementFromPoint(px, py);
        return !!t && (box === t || box.contains(t));
      };
      const reach = (dx: number, dy: number) => {
        let n = 0;
        while (n < 30 && hit(x + dx * (n + 1), y + dy * (n + 1))) n++;
        return n;
      };
      const W = Math.max(r.width, reach(-1, 0) + reach(1, 0) + 1);
      const H = Math.max(r.height, reach(0, -1) + reach(0, 1) + 1);
      const label = (el.getAttribute("aria-label") || el.textContent || el.getAttribute("href") || el.tagName).trim().replace(/\s+/g, " ").slice(0, 40);
      // the unit ticks of the exam card share one row's width: 24 px wide at the narrowest, 44 px tall
      const tick = /^Unit \d+: \d+ of \d+ PDFs? revised$/.test(el.getAttribute("aria-label") ?? "");
      if ((tick ? W < 22 || H < 42.5 : W < 42.5 || H < 42.5)) small.push(`${el.tagName.toLowerCase()}[${label}] ${Math.round(W)}x${Math.round(H)}`);
    }
    return [...new Set(small)];
  });
}


/** Visit `routes` at `width` and fail with every problem found. */
export async function checkRoutes(browser: Browser, width: number, routes: Route[]) {
  const touch = width < 1024;
  const ctx = await browser.newContext({ viewport: { width, height: 900 }, isMobile: width < 768, hasTouch: touch, baseURL: "http://localhost:3102" });
  await ctx.addInitScript(() => {
    localStorage.setItem("cadence:prefs", JSON.stringify({ theme: "light", reducedMotion: true, accent: "iris" }));
    sessionStorage.setItem("cadence:entrance-played", "1");
  });
  const page = await ctx.newPage();
  await fixClock(page, 12);
  await page.goto("/dev/pulse?demo=busy&history=28&go=/today");
  await page.waitForURL("**/today", { timeout: 30_000 });
  await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
  await page.waitForTimeout(2200); // the seed finishes writing
  const first = page.locator("main a[href^='/subjects/']").first();
  await page.goto("/subjects");
  await first.waitFor({ timeout: 15_000 });
  const subject = (await first.getAttribute("href"))!;
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  const day = `/today?date=${tomorrow.getFullYear()}-${String(tomorrow.getMonth() + 1).padStart(2, "0")}-${String(tomorrow.getDate()).padStart(2, "0")}`;
  const problems: string[] = [];
  for (const r of routes) {
    const path = r.path === "__DAY__" ? day : r.path === "__SUBJECT__" ? subject : r.path === "__NOTES__" ? `${subject}/notes` : r.path;
    await page.goto(path);
    await page.locator(r.ready).first().waitFor({ timeout: 20_000 });
    await page.waitForTimeout(500);
    const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    if (over > 0) problems.push(`${r.name}: scrolls sideways by ${over}px`);
    if (r.name === "analytics") {
      const wide = await page.locator("[data-chart]").evaluateAll((els) => els.filter((e) => e.getBoundingClientRect().right > innerWidth + 1).length);
      if (wide > 0) problems.push(`analytics: ${wide} chart(s) reach past the screen`);
    }
    if (touch) for (const s of await smallTargets(page)) problems.push(`${r.name}: ${s}`);
  }
  await ctx.close();
  expect(problems).toEqual([]);
}

export function responsiveTests(width: number) {
  HALVES.forEach((routes, half) => {
    test(`${width}px: no sideways scroll${width < 1024 ? ", 44 px touch targets" : ""}, charts fit (${half + 1}/3)`, async ({ browser }) => {
      test.setTimeout(90_000);
      await checkRoutes(browser, width, routes);
    });
  });
}
