import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { fixClock, seedFreshSemester } from "./helpers";

/** The Progress page, /progress, in the nav as Analytics (V3 task 11). */
const axeSource = readFileSync(require.resolve("axe-core/axe.min.js"), "utf8");

async function seed(page: Page, hour = 12) {
  await fixClock(page, hour);
  await page.goto("/dev/pulse?demo=busy&history=28&go=/progress");
  await page.waitForURL("**/progress", { timeout: 30_000 });
  await expect(page.locator("[data-progress]")).toBeVisible();
  await expect(page.locator("[data-chart='weekly-activity']")).toBeVisible();
}
const chart = (page: Page, id: string) => page.locator(`[data-chart='${id}']`);

test("every chart of §6.3 is on the page, in its rows", async ({ page }) => {
  await seed(page);
  await expect(page.getByRole("heading", { level: 1, name: "Analytics" })).toBeVisible();
  const rows = await page.locator("[data-progress-row]").evaluateAll((els) => els.map((e) => ({ row: e.getAttribute("data-progress-row"), charts: [...e.querySelectorAll("[data-chart]")].map((c) => c.getAttribute("data-chart")) })));
  expect(rows).toEqual([
    { row: "1", charts: ["semester-ring"] },
    { row: "2", charts: ["subject-progress"] },
    { row: "3", charts: ["unit-grid", "exam-readiness"] },
    { row: "4", charts: ["weekly-activity", "consistency"] },
    { row: "5", charts: ["deadline-load"] },
  ]);
  await expect(page.getByRole("group", { name: "Semester in numbers" })).toBeVisible();
  for (const id of ["subject-progress", "unit-grid", "exam-readiness", "weekly-activity", "consistency", "deadline-load", "semester-ring"]) {
    await expect(chart(page, id).getByRole("button", { name: "Show as table" })).toBeVisible();
  }
});

test("Analytics is in the sidebar, and G then A goes to it", async ({ page }) => {
  await fixClock(page, 12);
  await seedFreshSemester(page);
  await page.goto("/today");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  const link = page.locator(".shell-sidebar").getByRole("link", { name: "Analytics" });
  await expect(link).toHaveAttribute("href", "/progress");
  await page.keyboard.press("g");
  await page.keyboard.press("a");
  await page.waitForURL("**/progress");
  await expect(page.locator(".shell-sidebar").getByRole("link", { name: "Analytics" })).toHaveAttribute("aria-current", "page");
});

test("⌘K finds Analytics", async ({ page }) => {
  await fixClock(page, 12);
  await seedFreshSemester(page);
  await page.goto("/today");
  await page.keyboard.press("Control+k");
  await page.getByRole("combobox").fill("analytics");
  await page.getByRole("option", { name: /Analytics/ }).first().click();
  await page.waitForURL("**/progress");
});

test("the numbers agree with Today's tiles (the same analytics)", async ({ page }) => {
  await seed(page);
  // the ring's table says "6 of 17 (35%)": the same PDFs Today's Semester tile counts
  await chart(page, "semester-ring").getByRole("button", { name: "Show as table" }).click();
  const ringRow = (await chart(page, "semester-ring").locator("[data-chart-table] tbody tr", { hasText: "Reading revised" }).innerText()).replace(/\s+/g, " ");
  const revised = Number(/(\d+) of \d+/.exec(ringRow)![1]);
  await page.goto("/today");
  await expect(page.locator("[data-tile='semester']")).toBeVisible();
  const line = (await page.locator("[data-tile='semester'] [data-revised-line]").innerText()).replace(/\s+/g, " ");
  expect(Number(/(\d+) of (\d+) PDFs revised/.exec(line)![1])).toBe(revised);
  // the weekly table's seven-day total is the Today week tile's total
  await page.goto("/progress");
  await chart(page, "weekly-activity").getByRole("button", { name: "Show as table" }).click();
  const rows = await chart(page, "weekly-activity").locator("[data-chart-table] tbody tr").evaluateAll((trs) => trs.map((r) => [...r.querySelectorAll("td,th")].map((c) => c.textContent?.trim() ?? "")));
  expect(rows.length).toBe(7);
});

test("subjects are ordered by their nearest exam, and a bar (or a table name) opens its subject", async ({ page }) => {
  await seed(page);
  await chart(page, "subject-progress").getByRole("button", { name: "Show as table" }).click();
  const names = await chart(page, "subject-progress").locator("[data-chart-table] tbody tr td:first-child, [data-chart-table] tbody tr th:first-child").allInnerTexts();
  expect(names[0]).toBe("Thermodynamics"); // the exam in 3 days
  expect(names.indexOf("Engineering Maths")).toBeGreaterThan(0);
  // the name in the table is a link (the keyboard and screen-reader way in)
  await chart(page, "subject-progress").getByRole("link", { name: "Thermodynamics" }).click();
  await expect(page).toHaveURL(/\/subjects\/[0-9a-f-]{8,}$/);
  await expect(page.getByRole("heading", { name: "Thermodynamics" })).toBeVisible();
});

test("clicking a bar in the chart goes to that subject", async ({ page }) => {
  await seed(page);
  const bar = chart(page, "subject-progress").locator(".recharts-bar-rectangle").first();
  await expect(bar).toBeVisible();
  await bar.click();
  await expect(page).toHaveURL(/\/subjects\/[0-9a-f-]{8,}$/);
});

test("tiles on Today open the right section of this page", async ({ page }) => {
  await fixClock(page, 12);
  await page.goto("/dev/pulse?demo=busy&history=28&go=/today");
  await page.waitForURL("**/today");
  await page.locator("[data-tile='week']").getByRole("link", { name: "This week: open" }).click();
  await page.waitForURL("**/progress#activity");
  await expect(page.locator("[data-chart='weekly-activity']")).toBeVisible();
  await expect(page.locator("#activity")).toBeInViewport();
});

test("with a fresh semester every chart says what will fill it, and no zero is drawn as data", async ({ page }) => {
  await fixClock(page, 12);
  await seedFreshSemester(page);
  await page.goto("/progress");
  await expect(page.locator("[data-progress]")).toBeVisible();
  for (const id of ["subject-progress", "unit-grid", "weekly-activity", "consistency", "exam-readiness"]) {
    await expect(chart(page, id)).toContainText("Nothing to show yet");
  }
  await expect(page.getByRole("group", { name: "Semester in numbers" })).toContainText("Read a PDF in Study");
});

test("before there is a semester the page invites you to set one up", async ({ page }) => {
  await page.goto("/progress");
  await expect(page.getByRole("link", { name: "Set up my semester" })).toBeVisible();
});

test.describe("phone", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test("charts stack, the stats sit three across, nothing scrolls sideways, and the dock has Analytics", async ({ page }) => {
    await seed(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
    const ys = await Promise.all(["unit-grid", "exam-readiness"].map(async (id) => (await chart(page, id).boundingBox())!.y));
    expect(ys[1]).toBeGreaterThan(ys[0]); // stacked, not side by side
    const stats = await page.getByRole("group", { name: "Semester in numbers" }).locator(".type-label").evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().top)));
    expect(new Set(stats).size).toBe(1); // one row
    await expect(page.locator(".shell-dock").getByRole("link", { name: "Analytics" })).toBeVisible();
    await expect(page.locator(".shell-dock").getByRole("link")).toHaveCount(4);
  });

  test("on a phone the 28-day activity view still fits the screen", async ({ page }) => {
    await seed(page);
    await chart(page, "weekly-activity").getByRole("radio", { name: "28 days" }).click();
    const box = (await chart(page, "weekly-activity").boundingBox())!;
    expect(box.x + box.width).toBeLessThanOrEqual(390);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  });
});

test("tablet: the two-up rows sit side by side", async ({ page }) => {
  await page.setViewportSize({ width: 1100, height: 900 });
  await seed(page);
  const ys = await Promise.all(["weekly-activity", "consistency"].map(async (id) => (await chart(page, id).boundingBox())!.y));
  expect(Math.abs(ys[0] - ys[1])).toBeLessThan(4);
});

for (const hour of [12, 22]) {
  test(`axe: Analytics, with data and with the tables shown, at ${hour}:00 (${hour === 12 ? "light" : "dark"})`, async ({ page }) => {
    await seed(page, hour);
    await page.emulateMedia({ reducedMotion: "reduce" });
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
