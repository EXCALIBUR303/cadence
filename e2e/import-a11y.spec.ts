import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import { samplePdf, seedFreshSemester } from "./helpers";

/** axe on each step of the Import PDFs dialog (docs/v3/IMPORT-FLOW.md). */
const axeSource = readFileSync(require.resolve("axe-core/axe.min.js"), "utf8");

test("axe: no WCAG A/AA violations on any step of the import dialog", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await seedFreshSemester(page);
  await page.goto("/subjects");
  await page.locator('main a[href^="/subjects/"]').first().click();
  await page.waitForURL(/\/subjects\/[^/]+$/);
  await page.getByRole("button", { name: "Import into a unit…" }).click();
  const dialog = page.getByTestId("import-dialog");
  await dialog.locator('input[type="file"]').setInputFiles([samplePdf("Graphs", 3), { name: "x.txt", mimeType: "text/plain", buffer: Buffer.from("x") }]);
  await expect(dialog.locator('[data-testid="staged-file"][data-status="ready"]')).toHaveCount(1, { timeout: 30_000 });
  await page.evaluate(axeSource);
  const run = () =>
    page.evaluate(async () => {
      // @ts-expect-error injected above
      const r = await window.axe.run('[data-testid="import-dialog"]', { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] } });
      return r.violations.map((v: { id: string; nodes: { html: string }[] }) => `${v.id}: ${v.nodes.slice(0, 2).map((n) => n.html.slice(0, 140)).join(" | ")}`);
    });
  expect(await run()).toEqual([]);
  await dialog.getByRole("button", { name: "Next" }).click();
  await dialog.getByLabel("Unit", { exact: true }).selectOption("new");
  expect(await run()).toEqual([]);
  await dialog.getByLabel("New unit name").fill("Unit 4");
  await dialog.getByRole("button", { name: "Next" }).click();
  await expect(page.getByTestId("import-step")).toHaveText("Step 3 of 3: Details");
  expect(await run()).toEqual([]);
});
