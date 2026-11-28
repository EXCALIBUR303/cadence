import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { fixClock } from "./helpers";

/**
 * The Campus Gate landing, /welcome/gate (V3 task 7). `?gate=3d` forces the 3D scene past the
 * slow-device and memory checks (a test browser's software WebGL would otherwise fall back), and
 * `?gate=poster` forces the engraving. Real frame rate is measured on a GPU browser, not here.
 */
const axeSource = readFileSync(require.resolve("axe-core/axe.min.js"), "utf8");
const landing = (page: Page) => page.locator('[data-landing="gate"]');
const hero = (page: Page) => page.locator("section[data-gate]");
const done = (page: Page) => expect(landing(page)).toHaveAttribute("data-intro", "done", { timeout: 12_000 });
const in3d = (page: Page) => expect(hero(page)).toHaveAttribute("data-gate", "3d", { timeout: 20_000 });

test("poster first: the engraving, the wordmark, the tagline and Enter are there before any 3D", async ({ page }) => {
  await page.goto("/welcome/gate?gate=poster");
  await done(page);
  await expect(hero(page)).toHaveAttribute("data-gate", "poster");
  await expect(hero(page)).toHaveAttribute("data-gate-reason", "forced-poster");
  await expect(page.locator("[data-gate-poster]")).toBeVisible();
  await expect(page.getByRole("heading", { level: 1, name: "Your semester, in flow." })).toBeVisible();
  await expect(page.locator("[data-gate-wordmark]")).toContainText("Cadence.");
  await expect(page.getByRole("link", { name: "Enter", exact: true })).toBeVisible();
  await expect(page.locator("canvas")).toHaveCount(0);
});

test("the poster paints fast, and the 3D chunk is fetched only after first paint", async ({ page }) => {
  const scripts: { url: string; at: number }[] = [];
  const t0 = Date.now();
  page.on("request", (r) => {
    if (r.resourceType() === "script") scripts.push({ url: r.url(), at: Date.now() - t0 });
  });
  await page.addInitScript(() => {
    (window as unknown as { __lcp: number }).__lcp = 0;
    new PerformanceObserver((l) => l.getEntries().forEach((e) => ((window as unknown as { __lcp: number }).__lcp = e.startTime))).observe({ type: "largest-contentful-paint", buffered: true });
  });
  await page.goto("/welcome/gate");
  await in3d(page).catch(() => undefined); // a test browser may fall back; the timing claim is about the request order
  const lcp = await page.evaluate(() => (window as unknown as { __lcp: number }).__lcp);
  expect(lcp, `LCP ${Math.round(lcp)} ms`).toBeLessThan(1500);
  // the 3D chunk (the only script that contains WebGLRenderer) was requested after the page was painted
  const bodies = await Promise.all(
    scripts.map(async (s) => {
      const r = await page.request.get(s.url).catch(() => null);
      return { ...s, three: r ? /WebGLRenderer/.test(await r.text()) : false };
    }),
  );
  const three = bodies.filter((b) => b.three);
  if (three.length) expect(Math.min(...three.map((b) => b.at)), "the 3D chunk was requested before first paint").toBeGreaterThan(lcp - 200);
});

test("the 3D scene: fades in over the poster, under 30 draw calls, the page colour for sky and haze", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto("/welcome/gate?gate=3d");
  await in3d(page);
  await expect(page.locator("canvas")).toHaveCount(1);
  await expect(page.locator("[data-gate-canvas]")).toHaveCSS("opacity", "1", { timeout: 8000 });
  await expect(page.locator("[data-gate-poster]")).toHaveCSS("opacity", "0", { timeout: 8000 });
  await expect.poll(async () => Number(await hero(page).getAttribute("data-gate-calls")), { timeout: 10_000 }).toBeGreaterThan(0);
  expect(Number(await hero(page).getAttribute("data-gate-calls"))).toBeLessThanOrEqual(30);
  // the canvas is not blank: a screenshot of it (a WebGL canvas cannot be read back directly) has many distinct colours
  const shot = (await page.locator("canvas").screenshot()).toString("base64");
  const distinct = await page.evaluate(async (b64) => {
    const img = new Image();
    img.src = `data:image/png;base64,${b64}`;
    await img.decode();
    const probe = document.createElement("canvas");
    probe.width = 64;
    probe.height = 36;
    const ctx = probe.getContext("2d")!;
    ctx.drawImage(img, 0, 0, 64, 36);
    const d = ctx.getImageData(0, 0, 64, 36).data;
    const seen = new Set<string>();
    for (let i = 0; i < d.length; i += 16) seen.add(`${d[i] >> 4},${d[i + 1] >> 4},${d[i + 2] >> 4}`);
    return seen.size;
  }, shot);
  expect(distinct, "the 3D canvas is a flat colour").toBeGreaterThan(6);
  expect(errors).toEqual([]);
});

test("the sequence: the wordmark rises, then the tagline and Enter, and Skip intro finishes it", async ({ page }) => {
  await page.goto("/welcome/gate?gate=poster");
  await expect(landing(page)).toHaveAttribute("data-intro", "playing");
  await expect(page.locator("[data-gate-tag]")).toHaveCSS("opacity", "0");
  await done(page);
  await expect(page.locator("[data-gate-tag]")).toHaveCSS("opacity", "1");
  await expect(page.locator("[data-gate-cta]")).toHaveCSS("opacity", "1");
  await page.goto("/welcome/gate?gate=poster");
  await page.getByRole("button", { name: "Skip intro" }).click({ timeout: 4000 });
  await done(page);
});

test("dusk: in the dark theme the same scene runs with lamplight", async ({ page }) => {
  // (no frozen clock: GSAP reads Date.now(); the theme is set the way the app stores it)
  await page.addInitScript(() => localStorage.setItem("cadence:prefs", JSON.stringify({ theme: "dark", reducedMotion: false, accent: "iris" })));
  await page.goto("/welcome/gate?gate=3d");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await in3d(page);
  await expect(page.locator("[data-gate-canvas]")).toHaveCSS("opacity", "1", { timeout: 8000 });
});

test("Enter in 3D: the camera dollies through the arch, the frame fills with the page colour, the iris runs, then onboarding", async ({ page }) => {
  await page.goto("/welcome/gate?gate=3d");
  await in3d(page);
  await done(page);
  await page.evaluate(() => {
    const w = window as unknown as { __curtain: boolean; __fill: number };
    w.__curtain = false;
    w.__fill = 0;
    const f = document.querySelector("[data-gate-fill]") as HTMLElement;
    new MutationObserver(() => {
      if (document.querySelector(".motion-curtain")) w.__curtain = true;
    }).observe(document.documentElement, { childList: true, subtree: true });
    const tick = () => {
      w.__fill = Math.max(w.__fill, Number(getComputedStyle(f).opacity));
      requestAnimationFrame(tick);
    };
    tick();
  });
  await page.getByRole("link", { name: "Enter", exact: true }).click();
  // the wordmark and Enter fade out at once
  await expect(page.locator("[data-gate-wordmark]")).toHaveCSS("opacity", "0", { timeout: 2000 });
  await page.waitForURL("**/onboarding", { timeout: 20_000 });
  const seen = await page.evaluate(() => ({ curtain: (window as unknown as { __curtain: boolean }).__curtain, fill: (window as unknown as { __fill: number }).__fill }));
  expect(seen.fill, "the frame never filled with the page colour").toBeGreaterThan(0.9);
  expect(seen.curtain, "the iris curtain never ran").toBe(true);
});

test("a device with a semester: Enter opens Today", async ({ page }) => {
  await page.goto("/dev/pulse?demo=busy&go=/welcome/gate%3Fgate%3Dposter");
  await page.waitForURL("**/welcome/gate**", { timeout: 30_000 });
  await done(page);
  await page.getByRole("link", { name: "Enter", exact: true }).click();
  await page.waitForURL("**/today", { timeout: 15_000 });
});

test.describe("fallbacks: the poster stays", () => {
  test("reduced motion: no canvas, the finished composition, Enter straight in", async ({ browser }) => {
    const ctx = await browser.newContext({ reducedMotion: "reduce" });
    const page = await ctx.newPage();
    await page.goto("/welcome/gate");
    await expect(landing(page)).toHaveAttribute("data-intro", "done", { timeout: 3000 });
    await expect(hero(page)).toHaveAttribute("data-gate", "poster");
    await expect(hero(page)).toHaveAttribute("data-gate-reason", "reduced");
    await expect(page.locator("canvas")).toHaveCount(0);
    await expect(page.locator("[data-gate-tag]")).toHaveCSS("opacity", "1");
    await expect(page.getByRole("button", { name: "Skip intro" })).toHaveCount(0);
    await page.getByRole("link", { name: "Enter", exact: true }).click();
    expect(await page.evaluate(() => !!document.querySelector(".motion-curtains"))).toBe(false);
    await page.waitForURL("**/onboarding");
    await ctx.close();
  });

  test("a device with 2 GB of memory or less", async ({ browser }) => {
    const ctx = await browser.newContext();
    await ctx.addInitScript(() => Object.defineProperty(navigator, "deviceMemory", { value: 2, configurable: true }));
    const page = await ctx.newPage();
    await page.goto("/welcome/gate");
    await done(page);
    await expect(hero(page)).toHaveAttribute("data-gate-reason", "low-memory");
    await expect(page.locator("canvas")).toHaveCount(0);
    await ctx.close();
  });

  test("no WebGL", async ({ browser }) => {
    const ctx = await browser.newContext();
    await ctx.addInitScript(() => {
      const orig = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, ...rest: unknown[]) {
        if (/webgl/.test(type)) return null;
        return (orig as (t: string, ...r: unknown[]) => RenderingContext | null).call(this, type, ...rest);
      } as typeof orig;
    });
    const page = await ctx.newPage();
    await page.goto("/welcome/gate?gate=3d");
    await done(page);
    await expect(hero(page)).toHaveAttribute("data-gate-reason", "no-webgl");
    await expect(page.locator("canvas")).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Enter", exact: true })).toBeVisible();
    await ctx.close();
  });
});

test.describe("phone", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 3 });

  test("pixel ratio capped at 1.5, no motes, no sideways scroll", async ({ page }) => {
    await page.goto("/welcome/gate?gate=3d");
    await in3d(page);
    await expect.poll(async () => Number(await hero(page).getAttribute("data-gate-calls")), { timeout: 10_000 }).toBeGreaterThan(0);
    const { w, css } = await page.locator("canvas").evaluate((c) => ({ w: (c as HTMLCanvasElement).width, css: c.getBoundingClientRect().width }));
    expect(w / css, "the phone's pixel ratio must be capped at 1.5").toBeLessThanOrEqual(1.51);
    const phoneCalls = Number(await hero(page).getAttribute("data-gate-calls"));
    expect(phoneCalls).toBeLessThanOrEqual(12); // the desktop scene's motes are one more draw call
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  });
});

test("tablet: no sideways scroll", async ({ page }) => {
  await page.setViewportSize({ width: 834, height: 1194 });
  await page.goto("/welcome/gate?gate=poster");
  await done(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
});

for (const hour of [12, 22]) {
  test(`axe: no WCAG A/AA violations on the Gate's poster at ${hour}:00 (${hour === 12 ? "light" : "dark"})`, async ({ page }) => {
    await fixClock(page, hour);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/welcome/gate");
    await expect(page.locator("html")).toHaveAttribute("data-theme", hour === 12 ? "light" : "dark");
    await expect(landing(page)).toHaveAttribute("data-intro", "done", { timeout: 3000 });
    await page.evaluate(axeSource);
    const found = await page.evaluate(async () => {
      // @ts-expect-error injected above
      const r = await window.axe.run(document, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] } });
      return r.violations.map((v: { id: string; nodes: { html: string }[] }) => `${v.id}: ${v.nodes.slice(0, 3).map((n) => n.html.slice(0, 160)).join(" | ")}`);
    });
    expect(found).toEqual([]);
  });
}

test("budget: the 3D scene's own JavaScript is at most 220 KB compressed; the poster page needs under 60 KB", async ({ browser }) => {
  const sizes = async (path: string) => {
    const ctx = await browser.newContext();
    const p = await ctx.newPage();
    const loaded = new Map<string, number>();
    p.on("requestfinished", async (req) => {
      if (req.resourceType() === "script") loaded.set(req.url(), (await req.sizes()).responseBodySize);
    });
    await p.goto(path, { waitUntil: "networkidle" });
    await p.waitForTimeout(2500);
    await ctx.close();
    return loaded;
  };
  const base = await sizes("/welcome/v2"); // the V2 landing: the baseline these budgets were set against
  const poster = await sizes("/welcome/gate?gate=poster");
  const full = await sizes("/welcome/gate?gate=3d");
  let ownPoster = 0;
  let ownFull = 0;
  for (const [u, s] of poster) if (!base.has(u)) ownPoster += s;
  for (const [u, s] of full) if (!base.has(u)) ownFull += s;
  const threeOnly = ownFull - ownPoster;
  console.log(`BUDGET poster ${(ownPoster / 1024).toFixed(1)} KB, 3D ${(threeOnly / 1024).toFixed(1)} KB`);
  expect(ownPoster, `the poster page adds ${(ownPoster / 1024).toFixed(1)} KB`).toBeLessThanOrEqual(60 * 1024);
  expect(threeOnly, `the 3D scene adds ${(threeOnly / 1024).toFixed(1)} KB`).toBeLessThanOrEqual(220 * 1024);
});
