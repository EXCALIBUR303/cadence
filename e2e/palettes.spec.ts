import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { skyCore } from "../lib/theme/sky-core";

/**
 * Stage 12 (PLAN_V2 §4.12): axe in the Auto theme's in-between palettes, not only plain day and
 * night. Each phase is checked at the minute its colours are strongest (where the mix is furthest
 * from plain day or night), found with the app's own sun maths for this machine's time zone and
 * no location, which is exactly what the page computes for itself.
 */
const axeSource = readFileSync(require.resolve("axe-core/axe.min.js"), "utf8");
const MIN = 60_000;

/** The minute today when `phase` is at full strength. */
function strongest(phase: "dawn" | "golden" | "dusk" | "predawn"): Date {
  const midnight = new Date();
  midnight.setHours(0, 0, 0, 0);
  const t = skyCore(midnight.getTime() + 12 * 60 * MIN, null, null).times;
  const at = { dawn: t.rise + MIN, golden: t.set - 2 * MIN, dusk: t.set + MIN, predawn: t.rise - 2 * MIN }[phase];
  return new Date(Math.floor(at / MIN) * MIN);
}

async function audit(page: Page, label: string) {
  await page.evaluate(axeSource);
  const found = await page.evaluate(async () => {
    // @ts-expect-error injected above
    const r = await window.axe.run(document, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] } });
    return r.violations.map((v: { id: string; nodes: { html: string; failureSummary?: string }[] }) => ({
      id: v.id,
      nodes: v.nodes
        // the Pulse timer's clipped digit columns read as visible text to axe (see a11y.spec.ts)
        .filter((n) => !(v.id === "label-content-name-mismatch" && n.html.includes("data-pulse")))
        .slice(0, 5)
        .map((n) => `${n.html.replace(/\s+/g, " ").slice(0, 200)} :: ${(n.failureSummary ?? "").replace(/\s+/g, " ").slice(0, 120)}`),
    }));
  });
  const real = found.filter((v: { nodes: string[] }) => v.nodes.length > 0);
  expect(real, `${label}: ${JSON.stringify(real, null, 1)}`).toEqual([]);
}

for (const [phase, family] of [
  ["dawn", "light"],
  ["golden", "light"],
  ["dusk", "dark"],
  ["predawn", "dark"],
] as const) {
  test(`axe in the ${phase} palette (${family} family): Today, Subjects, Schedule, Analytics`, async ({ page }) => {
    test.setTimeout(60_000);
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.clock.setFixedTime(strongest(phase));
    await page.goto("/dev/pulse");
    await page.getByRole("button", { name: "A month of study history, busy semester" }).click();
    await expect(page.getByText("Seeded: A month of study history, busy semester")).toBeVisible();
    await page.evaluate(() => localStorage.setItem("cadence:prefs", JSON.stringify({ mode: "auto", reducedMotion: true, accent: "iris" })));
    for (const route of ["/today", "/subjects", "/schedule", "/progress"]) {
      await page.goto(route);
      await expect(page.locator("html")).toHaveAttribute("data-sky", phase);
      await expect(page.locator("html")).toHaveAttribute("data-theme", family);
      // The Pulse's 6-second nudge fades its buttons in and out; axe reads a half-faded Dismiss
      // button as low contrast. Contrast is what is under test, so let the nudge finish first.
      const nudge = page.getByRole("button", { name: "Dismiss" });
      if ((await nudge.count()) > 0) {
        await expect(nudge).toHaveCount(0, { timeout: 12_000 }).catch(() => undefined);
        await page.waitForTimeout(600);
      }
      await audit(page, `${route} at ${phase}`);
    }
  });
}
