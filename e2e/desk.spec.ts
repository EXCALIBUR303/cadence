import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { format } from "date-fns";
import { fixClock } from "./helpers";

/**
 * The Desk landing, /welcome/desk (V3 task 5). Note: no frozen clock where the intro must play,
 * because GSAP reads Date.now() and would never advance (the axe tests use reduced motion).
 */
const axeSource = readFileSync(require.resolve("axe-core/axe.min.js"), "utf8");
const landing = (page: Page) => page.locator('[data-landing="desk"]');
const done = (page: Page) => expect(landing(page)).toHaveAttribute("data-intro", "done", { timeout: 12_000 });

async function seedBusy(page: Page) {
  await page.goto("/dev/pulse?demo=busy&go=/welcome/desk");
  await page.waitForURL("**/welcome/desk", { timeout: 30_000 });
}

test("a new device: the notebook writes a labelled sample day, and the sticky note has the real date", async ({ page }) => {
  await page.goto("/welcome/desk");
  await done(page);
  const now = new Date();
  const stage = page.locator("[data-stage]");
  await expect(stage.getByText("A sample day")).toBeVisible();
  await expect(stage.getByText(format(now, "d MMMM"))).toBeVisible();
  await expect(stage.getByText("Next class")).toBeVisible();
  await expect(stage.getByText("Exam", { exact: true })).toBeVisible();
  await expect(stage.getByText(/Sample data/i)).toBeVisible();
  await expect(page.locator("[data-desk='sticky']")).toContainText(format(now, "d"));
  await expect(page.getByRole("img", { name: /A desk seen from above.*sample day/ })).toBeVisible();
});

test("a device with a semester gets its own day, not the sample", async ({ page }) => {
  await seedBusy(page);
  await done(page);
  const stage = page.locator("[data-stage]");
  await expect(stage.getByText("Today", { exact: true })).toBeVisible();
  await expect(stage.getByText("A sample day")).toHaveCount(0);
  await expect(stage.getByText(/Sample data/i)).toHaveCount(0);
  await expect(stage.getByText("Thermodynamics exam")).toBeVisible();
  await expect(page.getByRole("link", { name: "Open today" })).toHaveAttribute("href", "/today");
});

test("the intro: lamp, materials in, focus pull on the background layers only, the page writes itself, then the call to action", async ({ page }) => {
  await page.goto("/welcome/desk");
  await expect(landing(page)).toHaveAttribute("data-intro", "playing");
  // the notebook has not been written yet
  await expect(page.locator("[data-line]").first()).toHaveCSS("opacity", "0");
  await done(page);
  await expect(page.locator("[data-line]").first()).toHaveCSS("opacity", "1");
  expect(await page.locator("[data-layer='back']").evaluate((el) => getComputedStyle(el).filter)).toContain("blur(2px)");
  expect(await page.locator("[data-layer='mid']").evaluate((el) => getComputedStyle(el).filter)).toContain("blur(2px)");
  // the notebook and the sticky note stay sharp
  for (const sel of ["[data-desk='notebook']", "[data-desk='sticky']"]) {
    expect(await page.locator(sel).evaluate((el) => getComputedStyle(el).filter), sel).toBe("none");
  }
  await expect(page.locator("[data-desk-cta]")).toHaveCSS("opacity", "1");
  // the notebook settles at its slight angle
  const t = await page.locator("[data-desk='notebook']").evaluate((el) => getComputedStyle(el).transform);
  expect(t).not.toBe("none");
});

test("pointer parallax: three depth layers follow the pointer, the front one most", async ({ page }) => {
  await page.goto("/welcome/desk");
  await done(page);
  const x = async (name: string) => page.locator(`[data-parallax='${name}']`).evaluate((el) => new DOMMatrix(getComputedStyle(el).transform).m41);
  const box = (await page.locator("[data-stage]").boundingBox())!;
  await page.mouse.move(box.x + box.width - 4, box.y + box.height / 2, { steps: 8 });
  await page.waitForTimeout(900);
  const [back, mid, front] = [await x("back"), await x("mid"), await x("front")];
  expect(front).toBeGreaterThan(mid);
  expect(mid).toBeGreaterThan(back);
  expect(front).toBeLessThanOrEqual(12.01);
  expect(back).toBeGreaterThan(1);
  await page.mouse.move(box.x + 4, box.y + box.height / 2, { steps: 8 });
  await page.waitForTimeout(900);
  expect(await x("front")).toBeLessThan(-1);
});

test("Open today: the page grows to fill the screen, then the iris, then Today", async ({ page }) => {
  await seedBusy(page);
  await done(page);
  await page.evaluate(() => {
    const w = window as unknown as { __open: boolean; __curtain: boolean };
    w.__open = false;
    w.__curtain = false;
    new MutationObserver(() => {
      if (document.querySelector("[data-desk-open]")) w.__open = true;
      if (document.querySelector(".motion-curtain")) w.__curtain = true;
    }).observe(document.documentElement, { childList: true, subtree: true });
  });
  await page.getByRole("link", { name: "Open today" }).click();
  await page.waitForURL("**/today", { timeout: 15_000 });
  const seen = await page.evaluate(() => ({ open: (window as unknown as { __open: boolean }).__open, curtain: (window as unknown as { __curtain: boolean }).__curtain }));
  expect(seen.open, "the notebook page never grew to fill the screen").toBe(true);
  expect(seen.curtain, "the iris curtain never ran").toBe(true);
  // the sheet must not sit over the app (the route may keep the landing alive, hidden)
  await expect(page.locator("[data-desk-open]")).toBeHidden();
  await expect(page.locator(".motion-curtains")).toHaveCount(0, { timeout: 12_000 });
  const covered = await page.evaluate(() => {
    const el = document.elementFromPoint(innerWidth / 2, innerHeight / 2);
    return !!el?.closest("[data-landing]");
  });
  expect(covered, "something from the landing page is on top of Today").toBe(false);
});

test("Skip intro finishes the desk", async ({ page }) => {
  await page.goto("/welcome/desk");
  await page.getByRole("button", { name: "Skip intro" }).click({ timeout: 4000 });
  await done(page);
  await expect(page.locator("[data-desk='books']")).toHaveCSS("opacity", "1");
});

test.describe("reduced motion", () => {
  test.use({ reducedMotion: "reduce" });

  test("the finished desk, no parallax, and Open today goes straight in", async ({ page }) => {
    await seedBusy(page);
    await expect(landing(page)).toHaveAttribute("data-intro", "done", { timeout: 2500 });
    await expect(page.locator("[data-desk='notebook']")).toHaveCSS("opacity", "1");
    await expect(page.locator("[data-line]").first()).toHaveCSS("opacity", "1");
    const box = (await page.locator("[data-stage]").boundingBox())!;
    await page.mouse.move(box.x + box.width - 4, box.y + box.height / 2, { steps: 6 });
    await page.waitForTimeout(500);
    expect(await page.locator("[data-parallax='front']").evaluate((el) => new DOMMatrix(getComputedStyle(el).transform).m41)).toBe(0);
    await page.getByRole("link", { name: "Open today" }).click();
    expect(await page.evaluate(() => !!document.querySelector("[data-desk-open], .motion-curtains"))).toBe(false);
    await page.waitForURL("**/today");
  });
});

test.describe("phone", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test("a top-down crop with the notebook across the width, no parallax and no sideways scroll", async ({ page }) => {
    await page.goto("/welcome/desk");
    await done(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
    const stage = (await page.locator("[data-stage]").boundingBox())!;
    const nb = (await page.locator("[data-desk='notebook']").boundingBox())!;
    expect(nb.width / stage.width).toBeGreaterThan(0.9);
    await expect(page.locator("[data-lamp]")).toHaveCount(0);
    expect(await page.locator("[data-parallax='front']").evaluate((el) => new DOMMatrix(getComputedStyle(el).transform).m41)).toBe(0);
    await expect(page.getByRole("banner").getByRole("link", { name: "Start your semester" })).toHaveCount(0);
  });
});

test("tablet: the desk scales to fit", async ({ page }) => {
  await page.setViewportSize({ width: 834, height: 1194 });
  await page.goto("/welcome/desk");
  await done(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
});

for (const hour of [12, 22]) {
  test(`axe: no WCAG A/AA violations on the finished Desk at ${hour}:00 (${hour === 12 ? "light" : "dark"})`, async ({ page }) => {
    await fixClock(page, hour);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/welcome/desk");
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

test("budget: the Desk's own JavaScript, GSAP and DrawSVG included, is under 60 KB compressed", async ({ browser }) => {
  const sizes = async (path: string) => {
    const ctx = await browser.newContext();
    const p = await ctx.newPage();
    const loaded = new Map<string, number>();
    p.on("requestfinished", async (req) => {
      if (req.resourceType() !== "script") return;
      loaded.set(req.url(), (await req.sizes()).responseBodySize);
    });
    await p.goto(path, { waitUntil: "networkidle" });
    await ctx.close();
    return loaded;
  };
  const base = await sizes("/welcome/v2"); // the V2 landing: the baseline these budgets were set against
  const desk = await sizes("/welcome/desk");
  let own = 0;
  for (const [url, size] of desk) if (!base.has(url)) own += size;
  console.log(`BUDGET ${(own / 1024).toFixed(1)} KB`);
  expect(own, `the Desk adds ${(own / 1024).toFixed(1)} KB over the V2 landing`).toBeLessThanOrEqual(60 * 1024);
});
