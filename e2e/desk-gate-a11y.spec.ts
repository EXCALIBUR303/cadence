import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import { fixClock } from "./helpers";

/**
 * The Desk → Gate landing's accessibility (docs/v3/LANDING-DESK-GATE.md, step 4): axe on the
 * finished desk in both palettes, and the keyboard's way through the desk.
 */
const axeSource = readFileSync(require.resolve("axe-core/axe.min.js"), "utf8");

for (const hour of [12, 22]) {
  test(`axe: no WCAG A/AA violations on the finished desk at ${hour}:00 (${hour === 12 ? "light" : "dark"})`, async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await fixClock(page, hour);
    await page.emulateMedia({ reducedMotion: "reduce" }); // the finished state
    await page.goto("/welcome/desk-gate");
    await expect(page.locator("html")).toHaveAttribute("data-theme", hour === 12 ? "light" : "dark");
    await expect(page.locator('[data-landing="desk-gate"]')).toHaveAttribute("data-intro", "done");
    await page.evaluate(axeSource);
    const found = await page.evaluate(async () => {
      // @ts-expect-error injected above
      const r = await window.axe.run(document, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] } });
      return r.violations.map((v: { id: string; nodes: { html: string }[] }) => `${v.id}: ${v.nodes.slice(0, 3).map((n) => n.html.slice(0, 160)).join(" | ")}`);
    });
    expect(found).toEqual([]);
  });
}

test("the keyboard goes through the desk as it is read: lamp, sticky note, page, pencil", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/welcome/desk-gate?motion=reduced");
  await expect(page.locator('[data-landing="desk-gate"]')).toHaveAttribute("data-intro", "done");
  await page.getByRole("button", { name: "Desk lamp" }).focus();
  const order: string[] = [];
  for (let i = 0; i < 4; i++) {
    order.push(await page.evaluate(() => document.activeElement?.getAttribute("data-desk-control") ?? document.activeElement?.tagName ?? ""));
    await page.keyboard.press("Tab");
  }
  expect(order).toEqual(["lamp", "sticky", "page", "pencil"]);
  // focus shows where it is (back onto the pencil, by keyboard)
  await page.keyboard.press("Shift+Tab");
  const outline = await page.evaluate(() => (document.activeElement ? getComputedStyle(document.activeElement).outlineStyle : "none"));
  expect(outline).not.toBe("none");
});
