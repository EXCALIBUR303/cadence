import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { fixClock } from "./helpers";

/** The Blueprint landing, /welcome/blueprint (V3 task 4). */
const axeSource = readFileSync(require.resolve("axe-core/axe.min.js"), "utf8");
const landing = (page: Page) => page.locator('[data-landing="blueprint"]');
const done = (page: Page) => expect(landing(page)).toHaveAttribute("data-intro", "done", { timeout: 12_000 });

test("the drawing is the dashboard's own layout: header, exam card, four register rows, the dial and the ribbon", async ({ page }) => {
  await page.goto("/welcome/blueprint");
  await done(page);
  const ids = await page.locator("[data-block]").evaluateAll((els) => els.map((e) => e.getAttribute("data-block-id")));
  expect(ids).toEqual(["header", "exam", "row-0", "row-1", "row-2", "row-3", "dial", "ribbon"]);
  await expect(page.getByRole("img", { name: /preview of the Today screen/ })).toBeVisible();
});

test("the intro traces the outlines, then fills them with live blocks, and ends with Enter", async ({ page }) => {
  await page.goto("/welcome/blueprint");
  // early on, the blocks are still clipped away and the outlines are being drawn
  await expect(landing(page)).toHaveAttribute("data-intro", "playing");
  const early = await page.locator("[data-block-id='exam']").evaluate((el) => getComputedStyle(el).clipPath);
  expect(early).toMatch(/inset\(0px 100%|inset\(0px 100% 0px 0px\)|inset\(0% 100%/);
  await done(page);
  // by the end the outlines have crossfaded away and every block is fully open
  await expect(page.locator("[data-outline]").first()).toHaveCSS("opacity", "0");
  for (const id of ["header", "exam", "dial", "ribbon"]) {
    const clip = await page.locator(`[data-block-id='${id}']`).evaluate((el) => getComputedStyle(el).clipPath);
    expect(clip, id).toMatch(/inset\(0(px|%)? 0(px|%)? 0(px|%)? 0(px|%)?\)|none/);
  }
  await expect(page.getByRole("link", { name: "Start your semester" }).first()).toBeVisible();
});

test("the sample is labelled as a sample, and the annotations are listed as real text", async ({ page }) => {
  await page.goto("/welcome/blueprint");
  await done(page);
  await expect(page.locator("[data-title-block]")).toContainText(/Sample data/i);
  await expect(page.locator("[data-title-block]")).toContainText(/Cadence · Sheet 1 of 1 · Scale 1:1/i);
  const legend = page.getByRole("list", { name: "What each part of the drawing is" });
  await expect(legend.getByRole("listitem")).toHaveCount(5);
  await expect(legend).toContainText("The dial");
  await expect(page.locator("[data-pin]")).toHaveCount(5);
});

test("hovering a block, once the intro is over, brings its annotation back", async ({ page }) => {
  await page.goto("/welcome/blueprint");
  await done(page);
  await page.locator("[data-block-id='exam']").hover();
  await expect(page.locator("[data-stage]").getByText("How long is left, and how much of it you have revised.")).toBeVisible();
  await page.mouse.move(5, 5);
  await expect(page.locator("[data-stage]").getByText("How long is left, and how much of it you have revised.")).toHaveCount(0);
});

test("Skip intro jumps to the finished preview", async ({ page }) => {
  await page.goto("/welcome/blueprint");
  await page.getByRole("button", { name: "Skip intro" }).click({ timeout: 4000 });
  await done(page);
  await expect(page.locator("[data-block-id='dial']")).toHaveCSS("opacity", "1");
});

test("every GSAP-driven element is marked data-engine=gsap, and no Motion animates a block", async ({ page }) => {
  await page.goto("/welcome/blueprint");
  const unmarked = await page.locator("[data-block], [data-plate], [data-word]").evaluateAll((els) => els.filter((e) => e.getAttribute("data-engine") !== "gsap" && !e.closest("[data-engine='gsap']")).length);
  expect(unmarked).toBe(0);
});

test.describe("reduced motion", () => {
  test.use({ reducedMotion: "reduce" });

  test("the finished preview with its annotations pinned and listed, and Enter", async ({ page }) => {
    await page.goto("/welcome/blueprint");
    await expect(landing(page)).toHaveAttribute("data-intro", "done", { timeout: 2000 });
    await expect(page.locator("[data-block-id='dial']")).toHaveCSS("opacity", "1");
    await expect(page.locator("[data-pin]").first()).toHaveCSS("opacity", "1");
    await expect(page.getByRole("list", { name: "What each part of the drawing is" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Skip intro" })).toHaveCount(0);
    // the hover callout is part of the motion, so it stays off
    await page.locator("[data-block-id='exam']").hover();
    await expect(page.locator("[data-stage]").getByText("How long is left, and how much of it you have revised.")).toHaveCount(0);
  });
});

test.describe("phone", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test("a vertical sheet with three annotations, no sideways scroll, the preview inside the screen", async ({ page }) => {
    await page.goto("/welcome/blueprint");
    await done(page);
    const ids = await page.locator("[data-block]").evaluateAll((els) => els.map((e) => e.getAttribute("data-block-id")));
    expect(ids).toEqual(["header", "dial", "exam", "ribbon", "row-0", "row-1", "row-2"]);
    await expect(page.locator("[data-pin]")).toHaveCount(3);
    await expect(page.getByRole("list", { name: "What each part of the drawing is" }).getByRole("listitem")).toHaveCount(3);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
    const box = await page.locator("[data-stage]").boundingBox();
    expect(box!.x).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width).toBeLessThanOrEqual(390.5);
    // the header's Enter hides on a phone: the hero's is the one at the top
    await expect(page.getByRole("banner").getByRole("link", { name: "Start your semester" })).toHaveCount(0);
    await expect(page.locator("[data-bp-cta]").getByRole("link", { name: "Start your semester" })).toBeVisible();
  });
});

test("tablet: the sheet scales to fit, with no sideways scroll", async ({ page }) => {
  await page.setViewportSize({ width: 834, height: 1194 });
  await page.goto("/welcome/blueprint");
  await done(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  const box = await page.locator("[data-stage]").boundingBox();
  expect(box!.width).toBeLessThanOrEqual(834);
});

for (const hour of [12, 22]) {
  test(`axe: no WCAG A/AA violations on the finished Blueprint at ${hour}:00 (${hour === 12 ? "light" : "dark"})`, async ({ page }) => {
    await fixClock(page, hour);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/welcome/blueprint");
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

test("budget: the Blueprint's own JavaScript, GSAP and its plugins included, is under 60 KB compressed", async ({ page, browser }) => {
  const sizes = async (path: string) => {
    const ctx = await browser.newContext();
    const p = await ctx.newPage();
    const loaded = new Map<string, number>();
    p.on("requestfinished", async (req) => {
      if (req.resourceType() !== "script") return;
      const s = await req.sizes();
      loaded.set(req.url(), s.responseBodySize);
    });
    await p.goto(path, { waitUntil: "networkidle" });
    await ctx.close();
    return loaded;
  };
  void page;
  const base = await sizes("/welcome/v2"); // the V2 landing: the baseline these budgets were set against
  const blueprint = await sizes("/welcome/blueprint");
  let own = 0;
  for (const [url, size] of blueprint) if (!base.has(url)) own += size;
  test.info().annotations.push({ type: "budget", description: `${(own / 1024).toFixed(1)} KB compressed over the V2 landing` });
  console.log(`BUDGET ${(own / 1024).toFixed(1)} KB`);
  expect(own, `the Blueprint adds ${(own / 1024).toFixed(1)} KB over the V2 landing`).toBeLessThanOrEqual(60 * 1024);
});
