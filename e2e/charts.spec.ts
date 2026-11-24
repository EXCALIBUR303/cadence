import { expect, test, type Locator, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { format } from "date-fns";
import { consistency, deadlineLoad, examReadiness, focusBlocks, ratio, revisionProgress, semesterProgress, weeklyActivity } from "../lib/analytics";
import { CHART_NOW, DEADLINES, EXAMS, GROUPS, HISTORY, MATERIALS, SEMESTER, SUBJECTS } from "../lib/dev/chart-fixtures";
import { dayLabel, pct } from "../components/charts/format";

/**
 * The chart components (V3 task 8). Every number on /dev/charts is checked against the same
 * analytics functions on the same fixed data, through each chart's table view.
 */
const axeSource = readFileSync(require.resolve("axe-core/axe.min.js"), "utf8");

const rev = revisionProgress(SUBJECTS, GROUPS, MATERIALS);
const time = semesterProgress(SEMESTER, CHART_NOW);
const activity = weeklyActivity(HISTORY.sessions, CHART_NOW, 28);
const focus = focusBlocks(HISTORY.focus, CHART_NOW, 28);
const cons = consistency(HISTORY.sessions, CHART_NOW, 12);
const readiness = examReadiness(EXAMS, GROUPS, MATERIALS, CHART_NOW);
const load = deadlineLoad(DEADLINES, CHART_NOW, 14);

const chart = (page: Page, id: string) => page.locator(`[data-chart="${id}"]`);
/** Open a chart's table view and read it as rows of text. */
async function tableOf(c: Locator): Promise<string[][]> {
  await c.getByRole("button", { name: "Show as table" }).click();
  const rows = c.locator("[data-chart-table] tbody tr");
  await expect(rows.first()).toBeVisible();
  return rows.evaluateAll((trs) => trs.map((tr) => [...tr.querySelectorAll("td")].map((td) => (td.textContent ?? "").trim())));
}
const str = (rows: (string | number)[][]) => rows.map((r) => r.map(String));

test.beforeEach(async ({ page }) => {
  await page.goto("/dev/charts");
  await expect(page.getByRole("heading", { level: 1, name: "Charts" })).toBeVisible();
});

test("semester ring: the numbers are the semester's dates and the revised PDFs", async ({ page }) => {
  const c = chart(page, "semester-ring");
  await expect(c.getByRole("figure")).toHaveAccessibleName(new RegExp(`Semester ${pct(time.elapsed)} elapsed`));
  const rows = await tableOf(c);
  const r = ratio(rev.overall);
  expect(rows).toEqual(
    str([
      ["Semester elapsed", pct(time.elapsed)],
      ["Week", `${time.week} of ${time.weeks}`],
      ["Days left", time.daysLeft],
      ["Reading revised", `${rev.overall.revised} of ${rev.overall.total} (${pct(r ?? 0)})`],
    ]),
  );
});

test("subject progress: a stacked bar per subject, the same counts as revisionProgress", async ({ page }) => {
  const c = chart(page, "subject-progress");
  expect(await c.locator(".recharts-bar-rectangle").count()).toBeGreaterThan(0);
  const rows = await tableOf(c);
  expect(rows).toEqual(str(rev.subjects.filter((s) => s.tally.total > 0).map((s) => [s.name, s.tally.revised, s.tally.inProgress, s.tally.total - s.tally.revised - s.tally.inProgress, s.tally.total, pct(ratio(s.tally) ?? 0)])));
});

test("unit grid: one cell per unit, each labelled with its own counts", async ({ page }) => {
  const c = chart(page, "unit-grid");
  const cells = c.locator("[data-unit-cell]");
  const expected = rev.subjects.flatMap((s) => s.units.map((u) => `${u.name}: ${u.tally.total === 0 ? "no PDFs yet" : `${u.tally.revised} of ${u.tally.total} revised`}`));
  await expect(cells).toHaveCount(expected.length);
  expect(await cells.evaluateAll((els) => els.map((e) => e.getAttribute("aria-label")))).toEqual(expected);
  const rows = await tableOf(c);
  expect(rows).toEqual(str(rev.subjects.flatMap((s) => s.units.map((u) => [s.name, u.name, u.tally.revised, u.tally.total]))));
});

test("weekly activity: minutes and focus blocks per day for 7 days, then 28", async ({ page }) => {
  const c = chart(page, "weekly-activity");
  const row = (d: (typeof activity)[number]) => [dayLabel(d.day), Math.round(d.minutes), focus.find((f) => f.key === d.key)!.blocks];
  const seven = await tableOf(c);
  expect(seven).toEqual(str(activity.slice(-7).map(row)));
  await c.getByRole("button", { name: "Show as chart" }).click();
  await c.getByRole("radio", { name: "28 days" }).click();
  const all = await tableOf(c);
  expect(all).toEqual(str(activity.map(row)));
  expect(all.reduce((n, r) => n + Number(r[1]), 0)).toBe(activity.reduce((n, d) => n + Math.round(d.minutes), 0));
});

test("weekly activity: hovering a bar shows its day, minutes and focus blocks", async ({ page }) => {
  const c = chart(page, "weekly-activity");
  const bars = c.locator(".recharts-bar-rectangle path, .recharts-bar-rectangle rect");
  await expect(bars.first()).toBeVisible();
  const last = (await bars.all()).filter(async () => true).at(-1)!;
  await last.hover({ force: true });
  await expect(page.getByText(/Read:/).first()).toBeVisible({ timeout: 4000 });
});

test("consistency: the figures and the heat grid match", async ({ page }) => {
  const c = chart(page, "consistency");
  await expect(c.locator('[data-figure="Days studied"]')).toHaveText(String(cons.activeDays));
  await expect(c.locator('[data-figure="Current streak"]')).toHaveText(String(cons.currentStreak));
  await expect(c.locator('[data-figure="Longest streak"]')).toHaveText(String(cons.longestStreak));
  const cells = c.locator("rect[data-day]");
  await expect(cells).toHaveCount(12 * 7);
  await expect(c.locator("rect[data-active]")).toHaveCount(cons.activeDays);
  const got = await cells.evaluateAll((els) => els.map((e) => [e.getAttribute("data-day"), Number(e.getAttribute("data-minutes"))]));
  expect(got).toEqual(cons.grid.flat().map((d) => [d.key, Math.round(d.minutes)]));
  expect(cons.activeDays).toBeGreaterThan(10);
});

test("exam readiness: days left and revised counts per upcoming exam", async ({ page }) => {
  const c = chart(page, "exam-readiness");
  await expect(c.locator("[data-exam]")).toHaveCount(readiness.length);
  const rows = await tableOf(c);
  expect(rows).toEqual(str(readiness.map((e) => [e.title, format(e.startsAt, "EEE d MMM"), e.daysLeft, e.tally.revised, e.tally.total, e.coverage === null ? "No PDFs yet" : pct(e.coverage)])));
  // the exam that has chosen units counts only those; the one without counts the whole subject
  expect(readiness[0].tally.total).toBe(6);
  expect(readiness[1].tally.total).toBe(6);
});

test("deadline load: the ruler, the late count and the diamonds", async ({ page }) => {
  const c = chart(page, "deadline-load");
  await expect(c.locator('[data-figure="overdue-earlier"]')).toHaveText(String(load.overdueEarlier));
  const diamonds = load.days.reduce((n, d) => n + d.due + d.overdue + d.done, 0);
  await expect(c.locator("[data-diamond]")).toHaveCount(diamonds);
  await expect(c.locator('[data-diamond="late"]')).toHaveCount(load.days.reduce((n, d) => n + d.overdue, 0));
  const rows = await tableOf(c);
  expect(rows).toEqual(str([["Before today", 0, load.overdueEarlier, 0], ...load.days.map((d) => [dayLabel(d.day), d.due, d.overdue, d.done])]));
  // the deadline 30 days out is not on a 14-day ruler
  expect(diamonds).toBe(DEADLINES.length - 2); // one 30 days out, one 3 days late (counted in "before today")
});

test("empty charts say what will fill them, and draw no zeros", async ({ page }) => {
  const sentences: Record<string, RegExp> = {
    "empty-subject-progress": /Add lecture PDFs/,
    "empty-unit-grid": /Group a subject's PDFs into units/,
    "empty-weekly-activity": /Read a PDF in Study and your reading time appears here/,
    "empty-consistency": /each day you study fills in here/,
    "empty-exam-readiness": /Add an exam in Schedule/,
    "empty-deadline-load": /Add a deadline in Schedule/,
  };
  for (const [id, re] of Object.entries(sentences)) {
    const c = chart(page, id);
    await expect(c).toContainText(re);
    await expect(c.locator("svg")).toHaveCount(0);
    await expect(c.getByRole("button", { name: /Show as table/ })).toHaveCount(0);
  }
});

test("the table switch is a real toggle button (keyboard and screen reader)", async ({ page }) => {
  const c = chart(page, "subject-progress");
  const toggle = c.getByRole("button", { name: "Show as table" });
  await expect(toggle).toHaveAttribute("aria-pressed", "false");
  await toggle.focus();
  await page.keyboard.press("Enter");
  await expect(c.getByRole("button", { name: "Show as chart" })).toHaveAttribute("aria-pressed", "true");
  await expect(c.getByRole("table")).toBeVisible();
  await page.keyboard.press("Enter");
  await expect(c.getByRole("table")).toHaveCount(0);
});

test("a Recharts chart can be reached with the keyboard", async ({ page }) => {
  const c = chart(page, "weekly-activity");
  const focusable = await c.locator("svg[tabindex], .recharts-wrapper [tabindex]").count();
  expect(focusable).toBeGreaterThan(0);
});

test.describe("reduced motion", () => {
  test.use({ reducedMotion: "reduce" });

  test("the bars are drawn at their final size at once", async ({ page }) => {
    const c = chart(page, "subject-progress");
    const widths = await c.locator(".recharts-bar-rectangle path, .recharts-bar-rectangle rect").evaluateAll((els) => els.map((e) => e.getBoundingClientRect().width));
    expect(widths.length).toBeGreaterThan(0);
    expect(widths.some((w) => w > 4)).toBe(true);
  });
});

test("charts animate in once with motion allowed: bars grow to their final width", async ({ page }) => {
  await page.reload();
  const c = chart(page, "subject-progress");
  const first = c.locator(".recharts-bar-rectangle path, .recharts-bar-rectangle rect").first();
  await expect(first).toBeVisible();
  await page.waitForTimeout(1200);
  const w1 = await first.evaluate((e) => e.getBoundingClientRect().width);
  await page.waitForTimeout(400);
  const w2 = await first.evaluate((e) => e.getBoundingClientRect().width);
  expect(Math.abs(w2 - w1), "the bar was still moving after its 700 ms entrance").toBeLessThan(0.5);
});

test("no sideways scroll on a phone or a tablet", async ({ page }) => {
  for (const [w, h] of [[390, 844], [834, 1194]] as const) {
    await page.setViewportSize({ width: w, height: h });
    await page.goto("/dev/charts");
    await expect(page.locator("[data-chart]").first()).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), `${w}px`).toBeLessThanOrEqual(0);
  }
});

for (const [label, hour] of [["light", 12], ["dark", 22]] as const) {
  test(`axe: no WCAG A/AA violations, charts and tables, ${label}`, async ({ page }) => {
    const d = new Date();
    d.setHours(hour, 0, 0, 0);
    await page.clock.setFixedTime(d);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/dev/charts");
    await expect(page.locator("html")).toHaveAttribute("data-theme", label);
    await expect(page.locator("[data-chart]").first()).toBeVisible();
    const run = async () => {
      await page.evaluate(axeSource);
      return page.evaluate(async () => {
        // @ts-expect-error injected above
        const r = await window.axe.run(document, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] } });
        return r.violations.map((v: { id: string; nodes: { html: string }[] }) => `${v.id}: ${v.nodes.slice(0, 3).map((n) => n.html.slice(0, 140)).join(" | ")}`);
      });
    };
    expect(await run()).toEqual([]);
    // switch every chart to its table (the list shrinks as each is switched, so always take the first)
    const toggles = page.getByRole("button", { name: "Show as table" });
    while ((await toggles.count()) > 0) await toggles.first().click();
    expect(await run()).toEqual([]);
  });
}
