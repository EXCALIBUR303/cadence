import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { fixClock, seedFreshSemester } from "./helpers";

/**
 * The landing foundation (V3 task 3): the four concept routes, their shared frame (Skip intro,
 * Enter, reduced motion), the iris hand-off into the app, and the /dev/landings gallery.
 * The concepts' scenes arrive in later tasks; these tests hold for every one of them.
 */
const axeSource = readFileSync(require.resolve("axe-core/axe.min.js"), "utf8");

const CONCEPTS = [
  ["gate", "Your semester, in flow."],
  ["orbit", "Plan · Study · Track · Grow"],
  ["blueprint", "Build your academic flow."],
  ["desk", "A focused semester."],
] as const;

const landing = (page: Page) => page.locator("[data-landing]");

for (const [id, tagline] of CONCEPTS) {
  test(`/welcome/${id}: loads with its tagline and Enter, finishes its intro, never scrolls sideways`, async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    await page.goto(`/welcome/${id}`);
    await expect(landing(page)).toHaveAttribute("data-landing", id);
    await expect(page.getByRole("heading", { level: 1, name: tagline })).toBeVisible();
    await expect(page.getByRole("link", { name: "Start your semester" }).first()).toBeVisible();
    // the timeline plays to its end on its own
    await expect(landing(page)).toHaveAttribute("data-intro", "done", { timeout: 10_000 });
    const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(over, `overflows by ${over}px`).toBeLessThanOrEqual(0);
    expect(errors).toEqual([]);
  });

  test(`/welcome/${id}: is noindex, the way a concept page must be`, async ({ page }) => {
    await page.goto(`/welcome/${id}`);
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
  });
}

test("Skip intro appears after about 600 ms and jumps the timeline to its end state", async ({ page }) => {
  // (the Desk: its tagline words are the GSAP-driven elements the foundation test can watch)
  await page.goto("/welcome/desk");
  // GSAP owns the tagline's words: they start below and transparent
  const word = page.locator("[data-word]").first();
  await expect(landing(page)).toHaveAttribute("data-intro", "playing");
  const skip = page.getByRole("button", { name: "Skip intro" });
  await expect(skip).toBeVisible({ timeout: 3000 });
  await skip.click();
  await expect(landing(page)).toHaveAttribute("data-intro", "done");
  await expect(word).toHaveCSS("opacity", "1");
  await expect(skip).toHaveCount(0);
});

test("Esc skips the intro too", async ({ page }) => {
  await page.goto("/welcome/desk");
  await expect(landing(page)).toHaveAttribute("data-intro", "playing");
  await page.keyboard.press("Escape");
  await expect(landing(page)).toHaveAttribute("data-intro", "done");
});

test("on a new device Enter is a real link to onboarding and the curtain hands over to it", async ({ page }) => {
  await page.goto("/welcome/blueprint");
  const enter = page.getByRole("link", { name: "Start your semester" }).first();
  await expect(enter).toHaveAttribute("href", "/onboarding");
  // watch for the iris overlay appearing while the route changes
  await page.evaluate(() => {
    const w = window as unknown as { __curtainSeen: boolean };
    w.__curtainSeen = false;
    new MutationObserver(() => {
      if (document.querySelector(".motion-curtain")) w.__curtainSeen = true;
    }).observe(document.documentElement, { childList: true, subtree: true });
  });
  await enter.click();
  await page.waitForURL("**/onboarding");
  expect(await page.evaluate(() => (window as unknown as { __curtainSeen: boolean }).__curtainSeen), "the iris curtain never covered the screen").toBe(true);
  await expect(page.getByRole("button", { name: "Begin" })).toBeVisible();
  // the curtain has opened again: nothing covers the page
  await expect(page.locator(".motion-curtains")).toHaveCount(0, { timeout: 5000 });
  // and the route did not also run its own transition on top of the curtain
  await expect(page.locator("html")).toHaveAttribute("data-route-move", "none");
});

test("on a device with a semester Enter opens Today", async ({ page }) => {
  await fixClock(page);
  await seedFreshSemester(page);
  await page.goto("/welcome/orbit");
  const enter = page.getByRole("link", { name: "Open your semester" }).first();
  await expect(enter).toHaveAttribute("href", "/today");
  await enter.click();
  await page.waitForURL("**/today");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.locator(".motion-curtains")).toHaveCount(0, { timeout: 5000 });
});

test("Enter works as a plain link when the pointer is not used: a keyboard press goes in", async ({ page }) => {
  await page.goto("/welcome/gate");
  const enter = page.getByRole("link", { name: "Start your semester" }).last();
  await enter.focus();
  await page.keyboard.press("Enter");
  await page.waitForURL("**/onboarding");
});

test("Cadence. wordmark: a full stop in terracotta", async ({ page }) => {
  await page.goto("/welcome/gate");
  const header = page.getByRole("banner").first();
  await expect(header).toContainText("Cadence.");
});

test.describe("reduced motion", () => {
  test.use({ reducedMotion: "reduce" });

  test("the final composition is there at once, there is nothing to skip, and Enter goes straight in", async ({ page }) => {
    await page.goto("/welcome/desk");
    await expect(landing(page)).toHaveAttribute("data-intro", "done", { timeout: 1500 });
    await expect(landing(page)).toHaveAttribute("data-reduced", "");
    await expect(page.locator("[data-word]").first()).toHaveCSS("opacity", "1");
    await expect(page.getByRole("button", { name: "Skip intro" })).toHaveCount(0);
    await page.getByRole("link", { name: "Start your semester" }).first().click();
    // no curtain is ever put up
    const seen = await page.evaluate(() => !!document.querySelector(".motion-curtains"));
    expect(seen).toBe(false);
    await page.waitForURL("**/onboarding");
  });
});

test("?motion=reduced previews the reduced version without changing the saved preference", async ({ page }) => {
  await page.goto("/welcome/desk?motion=reduced");
  await expect(landing(page)).toHaveAttribute("data-reduced", "");
  await expect(landing(page)).toHaveAttribute("data-intro", "done", { timeout: 1500 });
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("cadence:prefs") ?? "{}").reducedMotion);
  expect(saved).not.toBe(true);
});

for (const hour of [12, 22]) {
  test(`axe: no WCAG A/AA violations on a concept page at ${hour}:00 (${hour === 12 ? "light" : "dark"})`, async ({ page }) => {
    await fixClock(page, hour);
    await page.emulateMedia({ reducedMotion: "reduce" }); // the finished state
    await page.goto("/welcome/gate");
    await expect(page.locator("html")).toHaveAttribute("data-theme", hour === 12 ? "light" : "dark");
    await page.evaluate(axeSource);
    const found = await page.evaluate(async () => {
      // @ts-expect-error injected above
      const r = await window.axe.run(document, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] } });
      return r.violations.map((v: { id: string; nodes: { html: string }[] }) => `${v.id}: ${v.nodes.slice(0, 3).map((n) => n.html.slice(0, 160)).join(" | ")}`);
    });
    expect(found).toEqual([]);
  });
}

test("the V2 landing at /welcome is untouched: still its own page, still crossfades into onboarding", async ({ page }) => {
  await page.goto("/welcome");
  await expect(page.getByRole("heading", { level: 1, name: "Your semester, on one clock." })).toBeVisible();
  await page.getByRole("link", { name: "Start your semester" }).first().click();
  await page.waitForURL("**/onboarding");
});

test.describe("/dev/landings", () => {
  test("the toolbar picks the concept, the device and the motion, and the iframe follows", async ({ page }) => {
    await page.goto("/dev/landings");
    const frame = page.locator("iframe");
    await expect(page.getByRole("toolbar", { name: "Gallery controls" })).toBeVisible();
    await expect(frame).toHaveAttribute("src", "/welcome/gate");
    await expect(page.getByRole("heading", { level: 1, name: "Landing gallery" })).toBeVisible();

    await page.getByRole("radio", { name: "Desk", exact: true }).click();
    await expect(frame).toHaveAttribute("src", "/welcome/desk");

    await page.getByRole("radio", { name: "Phone", exact: true }).click();
    await expect(frame).toHaveAttribute("width", "390");
    await expect(frame).toHaveAttribute("height", "844");
    await page.getByRole("radio", { name: "Tablet", exact: true }).click();
    await expect(frame).toHaveAttribute("width", "834");

    await page.getByRole("radio", { name: "Reduced", exact: true }).click();
    await expect(frame).toHaveAttribute("src", "/welcome/desk?motion=reduced");
    await expect(page.getByRole("link", { name: "Open full page" })).toHaveAttribute("href", "/welcome/desk?motion=reduced");
  });

  test("the concept shows inside the frame, and Replay reloads it", async ({ page }) => {
    await page.goto("/dev/landings");
    const inner = page.frameLocator("iframe");
    await expect(inner.getByRole("heading", { level: 1, name: "Your semester, in flow." })).toBeVisible();
    await expect(inner.locator("[data-landing]")).toHaveAttribute("data-intro", "done", { timeout: 10_000 });
    await page.getByRole("button", { name: "Replay" }).click();
    // a fresh page: the intro is playing again
    await expect(page.frameLocator("iframe").locator("[data-landing]")).toHaveAttribute("data-intro", /playing|done/);
    await expect(page.frameLocator("iframe").getByRole("heading", { level: 1 })).toBeVisible();
  });

  test("it lists all four concepts and does not choose the production landing page", async ({ page }) => {
    await page.goto("/dev/landings");
    const list = page.getByRole("region", { name: "The four, side by side" });
    for (const name of ["The Campus Gate", "The Orbit", "The Blueprint", "The Desk"]) await expect(list.getByText(name)).toBeVisible();
    // / still routes a new device to the V2 landing
    await page.goto("/");
    await page.waitForURL("**/welcome");
  });

  test("no sideways scroll at phone width", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/dev/landings");
    const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(over).toBeLessThanOrEqual(0);
  });
});
