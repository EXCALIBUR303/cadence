import { chromium, test } from "@playwright/test";
import { appendFileSync } from "node:fs";

/** T14 discovery: every route at five widths. Lists sideways scroll and (on touch) targets under 44 px. Not a test suite. */
const BASE = process.env.BASE_URL ?? "http://localhost:3102";
const WIDTHS = [390, 834, 1024, 1280, 1440];
const ROUTES: [string, string, string][] = [
  ["today", "/today", "main h1"],
  ["today-day", "__DAY__", "[data-day-banner]"],
  ["subjects", "/subjects", "main a[href^='/subjects/']"],
  ["schedule-week", "/schedule", "[data-col-date]"],
  ["schedule-month", "/schedule?tab=calendar&view=month", "[data-month]"],
  ["schedule-exams", "/schedule?tab=exams", "main h1"],
  ["schedule-deadlines", "/schedule?tab=deadlines", "main h1"],
  ["schedule-semester", "/schedule?tab=semester", "main h1"],
  ["analytics", "/progress", "[data-chart='deadline-load']"],
  ["pulse", "/pulse", "[data-pulse-page]"],
  ["focus", "/focus", "main"],
];

// one short browser per width (a long-lived one gets killed in this environment)
for (const width of WIDTHS) {
  test(`t14 sweep ${width}`, async () => {
  test.setTimeout(300_000);
  const out: string[] = [];
  const b = await chromium.launch({ channel: "chrome" });
  {
    const touch = width < 1024;
    const ctx = await b.newContext({ baseURL: BASE, viewport: { width, height: 900 }, isMobile: width < 768, hasTouch: touch });
    await ctx.addInitScript(() => {
      localStorage.setItem("cadence:prefs", JSON.stringify({ theme: "light", reducedMotion: true, accent: "iris" }));
      sessionStorage.setItem("cadence:entrance-played", "1");
    });
    const page = await ctx.newPage();
    const d = new Date();
    d.setHours(12, 0, 0, 0);
    await page.clock.setFixedTime(d);
    await page.goto("/dev/pulse?demo=busy&history=28&go=/today");
    await page.waitForURL("**/today", { timeout: 30_000 });
    await page.waitForTimeout(2500);
    const t = new Date(d.getTime() + 86_400_000);
    const day = `/today?date=${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, "0")}-${String(t.getDate()).padStart(2, "0")}`;
    const subj = await (async () => { await page.goto("/subjects"); await page.locator("main a[href^='/subjects/']").first().waitFor(); return page.locator("main a[href^='/subjects/']").first().getAttribute("href"); })();
    const routes = [...ROUTES, ["subject", subj!, "main h1"] as [string, string, string], ["notes", `${subj}/notes`, "main"] as [string, string, string]];
    for (const [name, path, wait] of routes) {
      try {
        await page.goto(path === "__DAY__" ? day : path);
        await page.locator(wait).first().waitFor({ timeout: 20_000 });
        await page.waitForTimeout(1500);
        const r = await page.evaluate((touchMode) => {
          const over = document.documentElement.scrollWidth - document.documentElement.clientWidth;
          const small: string[] = [];
          if (touchMode) {
            const sel = "a[href], button, [role=button], [role=radio], [role=menuitem], [role=tab], input:not([type=hidden]), select, textarea, summary";
            for (const el of document.querySelectorAll<HTMLElement>(sel)) {
              const cs = getComputedStyle(el);
              if (cs.visibility === "hidden" || cs.display === "none" || el.closest("[inert],[aria-hidden=true]")) continue;
              const rc = el.getBoundingClientRect();
              if (rc.width === 0 || rc.height === 0 || rc.right < 0 || rc.left > innerWidth || rc.bottom < 0) continue;
              if (el.matches("a[href]") && cs.display === "inline" && el.closest("p, li, span.text-sm, dd")) continue; // an inline link inside running text
              if (el.classList.contains("sr-only") || (cs.position === "fixed" && rc.width < 2)) continue;
              // a checkbox or radio inside a label: the label is the target
              const box = el.matches("input") && el.closest("label") ? el.closest("label")! : el;
              const r = box.getBoundingClientRect();
              // the effective hit area: probe outward from the centre until something else is under the point
              const cx = r.left + r.width / 2;
              const cy = r.top + r.height / 2;
              if (cy < 0 || cy > innerHeight) { /* off-screen vertically: probe needs it in view */ box.scrollIntoView({ block: "center" }); }
              const r2 = box.getBoundingClientRect();
              const cx2 = r2.left + r2.width / 2;
              const cy2 = r2.top + r2.height / 2;
              const hit = (x: number, y: number) => { const t = document.elementFromPoint(x, y); return !!t && (box === t || box.contains(t) || t.contains(box) && t !== document.body && t !== document.documentElement && t.matches("label,a,button")); };
              const reach = (dx: number, dy: number) => { let n = 0; while (n < 30 && hit(cx2 + dx * (n + 1), cy2 + dy * (n + 1))) n++; return n; };
              const w = reach(-1, 0) + reach(1, 0) + 1;
              const h = reach(0, -1) + reach(0, 1) + 1;
              const W = Math.max(r2.width, w), H = Math.max(r2.height, h);
              if (W < 42.5 || H < 42.5) {
                const label = (el.getAttribute("aria-label") || el.textContent || el.getAttribute("href") || el.tagName).trim().replace(/\s+/g, " ").slice(0, 36);
                small.push(`${el.tagName.toLowerCase()}[${label}] ${Math.round(W)}x${Math.round(H)}`);
              }
            }
          }
          return { over, small };
        }, touch);
        out.push(`${width} ${name}: overflow ${r.over}px${r.small.length ? `; ${r.small.length} small: ${[...new Set(r.small)].slice(0, 14).join(" | ")}` : ""}`);
      } catch (e) {
        out.push(`${width} ${name}: FAILED ${String((e as Error).message).split("\n")[0]}`);
      }
    }
    await ctx.close();
  }
  await b.close();
  appendFileSync(process.env.SWEEP_OUT ?? "t14-sweep.txt", out.join("\n") + "\n");
  });
}
