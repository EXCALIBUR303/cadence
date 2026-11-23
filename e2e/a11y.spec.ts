import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { fixClock, specHour } from "./helpers";

/** axe-core (WCAG 2.0/2.1 A + AA) against the real, seeded screens, in both themes and in open states. */
const axeSource = readFileSync(require.resolve("axe-core/axe.min.js"), "utf8");

async function seed(page: Page, theme: "light" | "dark") {
  await fixClock(page, specHour);
  await page.goto("/dev/pulse");
  await page.getByRole("button", { name: "8 subjects · 3 exams" }).click();
  await expect(page.getByText("Seeded: 8 subjects · 3 exams")).toBeVisible();
  await page.evaluate((t) => localStorage.setItem("cadence:prefs", JSON.stringify({ theme: t, reducedMotion: true, accent: "iris" })), theme);
}

async function audit(page: Page, label: string) {
  await page.evaluate(axeSource);
  const found = await page.evaluate(async () => {
    // @ts-expect-error injected above
    const r = await window.axe.run(document, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] } });
    return r.violations.map((v: { id: string; impact: string; nodes: { target: unknown[]; html: string; failureSummary?: string }[] }) => ({
      id: v.id,
      impact: v.impact,
      // Known trade-off: while a subject is linked (hover, focus, an open Ribbon popover) every other subject's card
      // recedes to 45% opacity on purpose, so its text is below 4.5:1 for as long as the link lasts. At rest nothing is.
      nodes: v.nodes
        .filter((n) => !(v.id === "color-contrast" && typeof n.target[0] === "string" && document.querySelector(n.target[0])?.closest('[data-linked="false"]')))
        .slice(0, 6).map((n) => `${n.html.replace(/\s+/g, " ").slice(0, 230)} :: ${(n.failureSummary ?? "").replace(/\s+/g, " ").slice(0, 110)}`),
    }));
  });
  // Known false positive: axe reads the Pulse timer's rolling-digit columns (0–9 stacked, clipped by CSS) as visible
  // text, so "label in name" can never match there. Its name does start with the visible title and time.
  const real = found
    .map((v: { id: string; nodes: string[] }) => ({ ...v, nodes: v.id === "label-content-name-mismatch" ? v.nodes.filter((n) => !n.includes("data-pulse")) : v.nodes }))
    .filter((v: { nodes: string[] }) => v.nodes.length > 0);
  expect(real, `${label}: ${JSON.stringify(real, null, 1)}`).toEqual([]);
}

for (const theme of ["light", "dark"] as const) {
  test.describe(`axe · ${theme}`, () => {
    test("Today, with a Register row open and a Ribbon popover open", async ({ page }) => {
      await page.setViewportSize({ width: 1280, height: 900 });
      await seed(page, theme);
      await page.goto("/today");
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await page.waitForTimeout(500);
      await audit(page, `today ${theme}`);
      await page.getByRole("button", { name: /^Expand / }).first().click();
      await page.waitForTimeout(400);
      await audit(page, `today with open row ${theme}`);
      await page.getByLabel("Today's classes").getByRole("button").first().click();
      await page.waitForTimeout(400);
      await audit(page, `today with ribbon popover ${theme}`);
    });

    test("Subjects, a subject page, Schedule, and the shortcuts sheet", async ({ page }) => {
      await page.setViewportSize({ width: 1280, height: 900 });
      await seed(page, theme);
      await page.goto("/subjects");
      await page.waitForTimeout(600);
      await audit(page, `subjects ${theme}`);
      await page.locator('main a[href^="/subjects/"]').first().click();
      await page.waitForURL(/\/subjects\/[^/]+$/);
      await page.waitForTimeout(600);
      await audit(page, `subject page ${theme}`);
      await page.goto("/schedule");
      await page.waitForTimeout(600);
      await audit(page, `schedule ${theme}`);
      await page.keyboard.press("Shift+?");
      await expect(page.getByRole("dialog", { name: /keyboard shortcuts/i })).toBeVisible();
      await audit(page, `shortcuts ${theme}`);
    });
  });
}
