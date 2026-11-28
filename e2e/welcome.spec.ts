import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { fixClock } from "./helpers";

/**
 * The root flow into the landing (/welcome, the Desk → Gate since V3), and the V2 landing it
 * replaced, kept at /welcome/v2 (PLAN_V2_MOTION §5, stage 3L).
 */
const axeSource = readFileSync(require.resolve("axe-core/axe.min.js"), "utf8");

async function seed(page: Page) {
  await page.goto("/dev/pulse");
  await page.getByRole("button", { name: "Fresh (as after onboarding)" }).click();
  await expect(page.getByText("Seeded: Fresh (as after onboarding)")).toBeVisible();
}

/** Scroll the whole page in steps, calling `check` at each. */
async function walk(page: Page, check: (y: number) => Promise<void>, steps = 12) {
  const total = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight);
  for (let i = 0; i <= steps; i++) {
    const y = Math.round((total * i) / steps);
    await page.evaluate((y) => window.scrollTo(0, y), y);
    await page.waitForTimeout(60);
    await check(y);
  }
}

test("a new device at / lands on the Desk → Gate, and Start leads into onboarding", async ({ page }) => {
  await page.goto("/");
  await page.waitForURL("**/welcome");
  await expect(page.locator('[data-landing="desk-gate"]')).toBeVisible();
  await expect(page.getByRole("heading", { level: 1, name: "A focused semester." })).toBeVisible();
  // straight in (Esc skips the gate's sequence; it is tested in desk-gate-stage*.spec.ts)
  await page.getByRole("link", { name: "Start your semester" }).first().click();
  await page.keyboard.press("Escape");
  await page.waitForURL("**/onboarding", { timeout: 10_000 });
  await expect(page.getByRole("button", { name: "Begin" })).toBeVisible();
});

test("the V2 landing is still whole at /welcome/v2", async ({ page }) => {
  await page.goto("/welcome/v2");
  await expect(page.getByRole("heading", { level: 1, name: "Your semester, on one clock." })).toBeVisible();
  // the dial draws itself on the visitor's clock
  await expect(page.getByRole("figure", { name: "Today as a 24-hour dial" })).toBeVisible();
});

test("a device with a semester skips the landing page; About Cadence still opens it", async ({ page }) => {
  await seed(page);
  await page.goto("/");
  await page.waitForURL("**/today");

  await page.getByRole("button", { name: "Settings" }).click();
  await page.getByRole("menuitem", { name: "About Cadence" }).click();
  await page.waitForURL("**/welcome");
  // this browser already has a semester: the buttons open it instead of onboarding
  await expect(page.getByRole("link", { name: "Open your semester" }).first()).toHaveAttribute("href", "/today");
});

for (const width of [375, 768, 1440]) {
  test(`no sideways scroll at ${width}px, top to bottom`, async ({ page }) => {
    await page.setViewportSize({ width, height: 860 });
    await page.goto("/welcome/v2");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await walk(page, async (y) => {
      const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(over, `overflows by ${over}px at y=${y}`).toBeLessThanOrEqual(0);
    }, 8);
  });
}

test("the sky section scrubs the day: light at noon, dark at night", async ({ page }) => {
  await page.goto("/welcome/v2");
  const section = page.locator('section[aria-labelledby="sky-title"]');
  const panel = page.locator("[data-sky-panel]");
  const scrollTo = (f: number) =>
    section.evaluate((el, f) => {
      const r = el.getBoundingClientRect();
      window.scrollTo(0, scrollY + r.top + (r.height - innerHeight) * f);
    }, f);
  await scrollTo(0.5);
  await expect(panel).toHaveAttribute("data-theme", "light");
  await scrollTo(1);
  await expect(panel).toHaveAttribute("data-theme", "dark");
  await expect(panel).toHaveAttribute("data-body", "moon");
});

test.describe("reduced motion", () => {
  test.use({ reducedMotion: "reduce" });

  test("plain text, finished pictures, nothing pinned", async ({ page }) => {
    await page.goto("/welcome/v2");
    // the headline and the typed line are plain text at once
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Your semester, on one clock.");
    await expect(page.getByText("Classes, exams, PDFs and notes — offline, on this device.")).toBeVisible();
    // the sky is four still panels, and no section is a tall pinned stage
    await expect(page.getByRole("list", { name: /Cadence at dawn/ }).getByRole("listitem")).toHaveCount(4);
    const tallest = await page.evaluate(() => Math.max(...[...document.querySelectorAll("main section")].map((s) => s.getBoundingClientRect().height / innerHeight)));
    expect(tallest).toBeLessThan(1.6);
    // the exam countdowns show their real numbers
    await expect(page.getByText("12 days to go")).toBeAttached();
  });
});

test("the largest paint lands within 2 s", async ({ page }) => {
  await page.goto("/welcome/v2");
  await page.waitForTimeout(2500);
  const lcp = await page.evaluate(
    () =>
      new Promise<number>((resolve) => {
        new PerformanceObserver((list) => {
          const e = list.getEntries();
          resolve(e[e.length - 1].startTime);
        }).observe({ type: "largest-contentful-paint", buffered: true });
      }),
  );
  expect(lcp).toBeLessThanOrEqual(2000);
});

for (const hour of [12, 22]) {
  test(`axe: no WCAG A/AA violations at ${hour}:00 (${hour === 12 ? "light" : "dark"})`, async ({ page }) => {
    await fixClock(page, hour);
    await page.emulateMedia({ reducedMotion: "reduce" }); // every section in its finished state
    await page.goto("/welcome/v2");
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
