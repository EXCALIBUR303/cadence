import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { fixClock } from "./helpers";

/** Axe on the Progress page (V3 task 11), in its own file: this environment closes a browser about 30 s into a file. */
const axeSource = readFileSync(require.resolve("axe-core/axe.min.js"), "utf8");

async function seed(page: Page, hour = 12) {
  await fixClock(page, hour);
  await page.goto("/dev/pulse?demo=busy&history=28&go=/progress");
  await page.waitForURL("**/progress", { timeout: 30_000 });
  await expect(page.locator("[data-progress]")).toBeVisible();
  await expect(page.locator("[data-chart='weekly-activity']")).toBeVisible();
}

for (const hour of [12, 22]) {
  test(`axe: Analytics, with data and with the tables shown, at ${hour}:00 (${hour === 12 ? "light" : "dark"})`, async ({ page }) => {
    await seed(page, hour);
    await page.emulateMedia({ reducedMotion: "reduce" });
    // each chart arrives by a 700 ms fade and rise (ChartFrame): axe reads a half-faded label as low contrast
    await page.waitForTimeout(1000);
    const run = async (label: string) => {
      await page.evaluate(axeSource);
      const found = await page.evaluate(async () => {
        // @ts-expect-error injected above
        const r = await window.axe.run(document, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] } });
        return r.violations
          .map((v: { id: string; nodes: { html: string }[] }) => ({ id: v.id, nodes: v.nodes.filter((n) => !(v.id === "label-content-name-mismatch" && n.html.includes("data-pulse"))) })) // the Pulse's clipped digits (see a11y.spec.ts)
          .filter((v: { nodes: unknown[] }) => v.nodes.length > 0)
          .map((v: { id: string; nodes: { html: string }[] }) => `${v.id}: ${v.nodes.slice(0, 2).map((n) => n.html.slice(0, 140)).join(" | ")}`);
      });
      expect(found, label).toEqual([]);
    };
    await run("charts");
    const toggles = page.getByRole("button", { name: "Show as table" });
    while ((await toggles.count()) > 0) await toggles.first().click();
    await run("tables");
  });
}
