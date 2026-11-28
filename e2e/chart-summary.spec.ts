import { expect, test, type Page } from "@playwright/test";
import { fixClock } from "./helpers";

/**
 * Every chart says its answer in one sentence (ARCHITECTURE §7), built by `lib/analytics/summary`
 * from the same result the chart draws; the wording itself is unit-tested there. Here: each chart
 * on Analytics shows its sentence and is described by it, and the sentence follows the chart.
 */
async function seed(page: Page) {
  await fixClock(page, 12);
  await page.goto("/dev/pulse?demo=busy&history=28&go=/progress");
  await page.waitForURL("**/progress", { timeout: 30_000 });
  await expect(page.locator("[data-chart='weekly-activity']")).toBeVisible();
}

test("every chart on Analytics carries its one-sentence summary, and is described by it", async ({ page }) => {
  await seed(page);
  const charts = page.locator("section[data-chart]");
  const n = await charts.count();
  expect(n).toBe(7);
  for (let i = 0; i < n; i++) {
    const chart = charts.nth(i);
    const summary = chart.locator("[data-chart-summary]");
    await expect(summary, `chart ${await chart.getAttribute("data-chart")}`).toHaveText(/\w.*\.$/);
    expect(await chart.getAttribute("aria-describedby")).toBe(await summary.getAttribute("id"));
  }
  await expect(page.locator("[data-chart='semester-ring'] [data-chart-summary]")).toHaveText(/^Week \d+ of \d+: \d+% of the semester has passed and \d+ of \d+ PDFs revised \(\d+%\)\.$/);
  await expect(page.locator("[data-chart='exam-readiness'] [data-chart-summary]")).toHaveText(/^Next: .+ exam in \d+ days, \d+% revised/);
});

test("the activity sentence follows the 7 / 28 day switch", async ({ page }) => {
  await seed(page);
  const sentence = page.locator("[data-chart='weekly-activity'] [data-chart-summary]");
  await expect(sentence).toHaveText(/^You read .+ in the last 7 days, most on /);
  await page.locator("[data-chart='weekly-activity']").getByRole("radio", { name: "28 days" }).click();
  await expect(sentence).toHaveText(/^You read .+ in the last 28 days, most on /);
});
