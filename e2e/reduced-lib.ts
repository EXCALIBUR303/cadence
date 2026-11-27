import { expect, test, type Browser } from "@playwright/test";
import { ROUTES, type Route } from "./responsive-lib";
import { fixClock } from "./helpers";

/**
 * V3 task 15: the reduced-motion walkthrough. On every route, with the OS asking for reduced
 * motion (or Cadence's own switch alone), once the page has settled:
 *  - nothing loops: no animation with infinite iterations is running;
 *  - nothing is still moving: no finite animation is mid-flight after the page's own settle time;
 *  - the page is complete (the route's content is there, not an empty frame).
 * The route-change crossfade is the browser's view transition: it is skipped under reduced motion
 * by the app (see `routeMove`), which e2e/motion.spec.ts covers.
 */
export const PARTS: Route[][] = [ROUTES.slice(0, 5), ROUTES.slice(5, 9), ROUTES.slice(9)];

export async function walk(browser: Browser, routes: Route[], mode: "os" | "app") {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, reducedMotion: mode === "os" ? "reduce" : "no-preference", baseURL: "http://localhost:3102" });
  await ctx.addInitScript((m) => {
    localStorage.setItem("cadence:prefs", JSON.stringify({ theme: "light", reducedMotion: m === "app", accent: "iris" }));
    sessionStorage.setItem("cadence:entrance-played", "1");
  }, mode);
  const page = await ctx.newPage();
  await fixClock(page, 12);
  await page.goto("/dev/pulse?demo=busy&history=28&go=/today");
  await page.waitForURL("**/today", { timeout: 30_000 });
  await page.waitForTimeout(2200);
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
    await page.waitForTimeout(1600);
    const found = await page.evaluate(() => {
      const describe = (a: Animation) => {
        const t = a.effect as KeyframeEffect | null;
        const el = t?.target as Element | null;
        const name = (a as CSSAnimation).animationName ?? (a as CSSTransition).transitionProperty ?? "waapi";
        return `${el?.tagName.toLowerCase()}${el?.className && typeof el.className === "string" ? "." + el.className.split(" ").slice(0, 2).join(".") : ""} ${name}`;
      };
      const running = document.getAnimations().filter((a) => a.playState === "running");
      const loops = running.filter((a) => (a.effect?.getTiming().iterations ?? 1) === Infinity).map(describe);
      const moving = running.filter((a) => (a.effect?.getTiming().iterations ?? 1) !== Infinity).map(describe);
      return { loops, moving };
    });
    for (const l of found.loops) problems.push(`${r.name}: loops: ${l}`);
    for (const m of found.moving) problems.push(`${r.name}: still moving: ${m}`);
  }
  await ctx.close();
  expect(problems).toEqual([]);
}

export function walkTests(parts: number[], mode: "os" | "app") {
  for (const i of parts) {
    test(`reduced motion (${mode === "os" ? "the OS asks" : "Cadence's own switch"}): routes ${i + 1}/3 settle and never loop`, async ({ browser }) => {
      test.setTimeout(90_000);
      await walk(browser, PARTS[i], mode);
    });
  }
}
