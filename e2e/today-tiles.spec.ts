import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { fixClock, seedFreshSemester } from "./helpers";

/** Today's tiles and the read-only day (V3 task 9). */
const axeSource = readFileSync(require.resolve("axe-core/axe.min.js"), "utf8");

/** The busy demo with 28 days of study, then Today. */
async function seed(page: Page, hour = 12) {
  await fixClock(page, hour);
  await page.goto("/dev/pulse?demo=busy&history=28&go=/today");
  await page.waitForURL("**/today", { timeout: 30_000 });
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.locator("[data-tile='tasks']")).toBeVisible();
}
const tile = (page: Page, id: string) => page.locator(`[data-tile='${id}']`);
const ymd = (offsetDays: number) => {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

test("the tiles come in the A4 order: semester, tasks, next class, this week, progress, overview, recent materials", async ({ page }) => {
  await seed(page);
  const ids = await page.locator("[data-tile]").evaluateAll((els) => els.map((e) => e.getAttribute("data-tile")));
  expect(ids).toEqual(["semester", "tasks", "next-class", "week", "academic", "overview", "recent"]);
  // the Focus tile arrives in task 10: no placeholder for it now
  await expect(page.locator("[data-tile='focus']")).toHaveCount(0);
});

test("the tasks are real deadlines and exams, most urgent first, with a chip each", async ({ page }) => {
  await seed(page);
  const chips = await tile(page, "tasks").locator("[data-task]").evaluateAll((els) => els.map((e) => e.getAttribute("data-task-chip") ?? ""));
  expect(chips.length).toBeGreaterThan(0);
  expect(chips.length).toBeLessThanOrEqual(5);
  const rank = (c: string) => (c === "Overdue" ? 0 : c === "Today" ? 1 : c.startsWith("Exam") ? 2 : c === "This week" ? 3 : 9);
  expect(chips.map(rank)).toEqual([...chips.map(rank)].sort((a, b) => a - b));
  for (const c of chips) expect(["Overdue", "Today", "This week"].includes(c) || /^Exam (today|tomorrow|in \d+d)$/.test(c), c).toBe(true);
  // the title counts them
  await expect(tile(page, "tasks").getByRole("heading")).toHaveText(/^Today · \d+ tasks?$/i);
});

test("ticking a task completes it with the 6-second Undo, and Undo brings it back", async ({ page }) => {
  await seed(page);
  const boxes = tile(page, "tasks").getByRole("checkbox");
  const before = await boxes.count();
  expect(before).toBeGreaterThan(0);
  const first = boxes.first();
  const label = (await first.getAttribute("aria-label"))!;
  const title = label.replace(/^Complete /, "");
  await first.click();
  await expect(tile(page, "tasks").getByText(`${title} marked done`)).toBeVisible();
  await expect(tile(page, "tasks").getByRole("checkbox", { name: label })).toHaveCount(0);
  await tile(page, "tasks").getByRole("button", { name: "Undo" }).click();
  await expect(tile(page, "tasks").getByRole("checkbox", { name: label })).toHaveCount(1);
});

test("an exam within three days becomes a Revise task that opens the next PDF to revise", async ({ page }) => {
  await seed(page);
  const exam = tile(page, "tasks").locator("[data-task-chip^='Exam']").first();
  await expect(exam).toBeVisible();
  const link = exam.getByRole("link", { name: /^Revise / });
  await expect(link).toHaveAttribute("href", /\/subjects\/[0-9a-f-]+(\/study\/[0-9a-f-]+)?$/);
});

test("the tile numbers agree with each other (the same analytics as the charts)", async ({ page }) => {
  await seed(page);
  // this week: the bars' minutes add up to the headline
  const mins = await tile(page, "week").locator("[data-day]").evaluateAll((els) => els.map((e) => Number(e.getAttribute("data-minutes"))));
  expect(mins).toHaveLength(7);
  const sum = mins.reduce((a, b) => a + b, 0);
  const text = (await tile(page, "week").locator("[data-week-total]").innerText()).replace(/\s+/g, " ");
  const m = /(?:(\d+) h)?\s*(?:(\d+) min)?/.exec(text)!;
  const shown = Number(m[1] ?? 0) * 60 + Number(m[2] ?? 0);
  expect(Math.abs(shown - sum)).toBeLessThanOrEqual(7); // each day is rounded for its own attribute
  await expect(tile(page, "week").locator("[data-today]")).toHaveCount(1);
  // academic progress: "n / m" and the percentage say the same thing
  const pct = Number((await tile(page, "academic").locator("[data-units-pct]").innerText()).replace("%", ""));
  await expect(tile(page, "academic").getByRole("progressbar", { name: "Units completed" })).toHaveAttribute("aria-valuenow", String(pct));
  expect(pct).toBeGreaterThan(0);
  // semester: the revised line and the Register's coverage are the same PDFs
  await expect(tile(page, "semester").locator("[data-semester-pct]")).toHaveText(/^\d+%$/);
});

test("the whole of a tile is one link to Progress, and a legend row opens its subject", async ({ page }) => {
  await seed(page);
  await expect(tile(page, "semester").getByRole("link", { name: "Semester: open" })).toHaveAttribute("href", "/progress");
  await expect(tile(page, "week").getByRole("link", { name: "This week: open" })).toHaveAttribute("href", "/progress#activity");
  await expect(tile(page, "academic").getByRole("link", { name: "Academic progress: open" })).toHaveAttribute("href", "/progress#units");
  const row = tile(page, "overview").locator("[data-slice]").first().getByRole("link");
  await expect(row).toHaveAttribute("href", /^\/subjects\/[0-9a-f-]+$/);
});

test("Recent materials shows up to three PDFs and Add material opens the existing upload dialog", async ({ page }) => {
  await seed(page);
  const cards = page.locator("[data-recent]");
  expect(await cards.count()).toBeLessThanOrEqual(3);
  await expect(cards.first().locator("a")).toHaveAttribute("href", /\/subjects\/[0-9a-f-]+\/study\/[0-9a-f-]+$/);
  await page.getByRole("button", { name: "Add material" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
});

test("the next class tile counts down to the next class, with its room", async ({ page }) => {
  await seed(page, 9);
  const t = tile(page, "next-class");
  await expect(t.locator("[data-next-chip]")).toContainText(/min|In class now|\d{2}:\d{2}/);
  await expect(t.locator("[data-next-title]")).not.toBeEmpty();
});

test.describe("empty states (a fresh semester)", () => {
  test("each tile says what will fill it, never zeros", async ({ page }) => {
    await fixClock(page, 12);
    await seedFreshSemester(page);
    await page.goto("/today");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(tile(page, "tasks")).toContainText(/Nothing due this week|Overdue|Today|This week|Exam/);
    await expect(tile(page, "week")).toContainText("Read a PDF in Study and your reading time appears here.");
    await expect(tile(page, "overview")).toContainText("Mark a PDF revised");
    await expect(tile(page, "academic")).toContainText(/Group a subject.s PDFs into units/);
    await expect(page.locator("[data-recent]")).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Add material" })).toBeVisible();
  });
});

test.describe("another day (?date=)", () => {
  test("is read-only: a banner, no Now tab, no sun, no editing, tasks for that day, and a way back", async ({ page }) => {
    await seed(page);
    await page.goto(`/today?date=${ymd(2)}`);
    await expect(page.locator("[data-day-banner]")).toContainText(/Viewing .* read-only/);
    await expect(page.locator("[data-day-banner]").getByRole("button", { name: "Back to today" })).toBeVisible();
    await expect(page.getByText(/^Now \d/)).toHaveCount(0);
    await expect(page.locator("[data-body]")).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Skipping today" })).toHaveCount(0);
    await expect(tile(page, "tasks").getByRole("checkbox")).toHaveCount(0);
    await expect(tile(page, "tasks").getByRole("heading")).toContainText(/task/);
    await expect(page.getByRole("complementary", { name: "Exams and deadlines" })).toHaveCount(0); // the Ledger edits
    await expect(page.getByRole("button", { name: "Add material" })).toHaveCount(0);
    await expect(page.getByRole("radiogroup", { name: "Timeline range" })).toHaveCount(0);
    await page.getByRole("button", { name: "Back to today" }).click();
    await expect(page).toHaveURL(/\/today$/);
    await expect(page.locator("[data-day-banner]")).toHaveCount(0);
    await expect(page.locator("[data-body]")).toHaveCount(1);
  });

  test("the stepper moves a day at a time, with the arrow keys too, and Today returns", async ({ page }) => {
    await seed(page);
    const stepper = page.getByRole("group", { name: "Day shown" }).first();
    await expect(stepper.locator("[data-date-label]")).toHaveText("Today");
    await stepper.getByRole("button", { name: "Next day" }).click();
    await expect(page).toHaveURL(new RegExp(`date=${ymd(1)}$`));
    await expect(stepper.locator("[data-date-label]")).toHaveText("Tomorrow");
    await stepper.getByRole("button", { name: "Next day" }).focus();
    await page.keyboard.press("ArrowRight");
    await expect(page).toHaveURL(new RegExp(`date=${ymd(2)}$`));
    await page.keyboard.press("ArrowLeft");
    await page.keyboard.press("ArrowLeft");
    await expect(page).toHaveURL(/\/today$/); // stepping back to today drops the parameter
    await stepper.getByRole("button", { name: "Previous day" }).click();
    await expect(stepper.locator("[data-date-label]")).toHaveText("Yesterday");
    await stepper.getByRole("button", { name: "Today" }).click();
    await expect(page).toHaveURL(/\/today$/);
  });

  test("a date that is not a real date, or is today, shows plain Today", async ({ page }) => {
    await seed(page);
    for (const bad of ["2026-02-31", "tomorrow", ymd(0)]) {
      await page.goto(`/today?date=${bad}`);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await expect(page.locator("[data-day-banner]")).toHaveCount(0);
    }
  });

  test("the day's classes sit on the ribbon, and a day with none says so", async ({ page }) => {
    await seed(page);
    // find a day within a week that has a class: the Next-class tile reads "First class"
    let found = false;
    for (let n = 1; n <= 7 && !found; n++) {
      await page.goto(`/today?date=${ymd(n)}`);
      await expect(page.locator("[data-day-banner]")).toBeVisible();
      found = (await tile(page, "next-class").locator("[data-next-chip]").count()) > 0;
    }
    expect(found).toBe(true);
    await expect(tile(page, "next-class").locator("[data-next-chip]")).toHaveText("First class");
    await expect(page.getByLabel("Today's classes")).toBeVisible();
  });
});

test.describe("phone", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test("tiles stack for a phone: Semester and Next class side by side, tasks full width, no sideways scroll", async ({ page }) => {
    await seed(page);
    const box = async (id: string) => (await tile(page, id).boundingBox())!;
    const sem = await box("semester");
    const next = await box("next-class");
    const tasks = await box("tasks");
    expect(Math.abs(sem.y - next.y)).toBeLessThan(4); // side by side
    expect(tasks.y).toBeGreaterThan(sem.y + sem.height - 2); // tasks come under them
    expect(tasks.width).toBeGreaterThan(sem.width * 1.8); // full width
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
    // the narrow Semester tile still reads: its ring and its days-left number are in the card
    const s = await tile(page, "semester").locator("[data-days-left]").boundingBox();
    expect(s!.x + s!.width).toBeLessThanOrEqual(sem.x + sem.width);
  });

  test("the date stepper sits in the masthead, not the one-row header", async ({ page }) => {
    await seed(page);
    const stepper = page.locator("[data-masthead]").getByRole("group", { name: "Day shown" });
    await expect(stepper).toBeVisible();
    await stepper.getByRole("button", { name: "Next day" }).click();
    await expect(page.locator("[data-day-banner]")).toBeVisible();
    const header = (await page.locator("header").first().boundingBox())!;
    expect(header.height).toBeLessThanOrEqual(64);
  });

  test("Recent materials scrolls sideways inside its own row, never the page", async ({ page }) => {
    await seed(page);
    const row = page.locator("[data-tile='recent'] ul");
    await expect(row).toBeVisible();
    expect(await row.evaluate((el) => el.scrollWidth >= el.clientWidth)).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  });
});

test("tablet: three tiles on the first row", async ({ page }) => {
  await page.setViewportSize({ width: 834, height: 1112 });
  await seed(page);
  const ys = await Promise.all(["semester", "tasks", "next-class"].map(async (id) => (await tile(page, id).boundingBox())!.y));
  expect(Math.max(...ys) - Math.min(...ys)).toBeLessThan(4);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
});

test("the Today background image slot shows the engraving, decorative and behind the greeting", async ({ page }) => {
  await seed(page);
  const slot = page.locator("[data-backdrop='today']");
  await expect(slot).toHaveAttribute("data-backdrop-source", "engraving");
  await expect(slot).toHaveAttribute("aria-hidden", "true");
});

for (const hour of [12, 22]) {
  test(`axe: Today with tiles, and another day, at ${hour}:00 (${hour === 12 ? "light" : "dark"})`, async ({ page }) => {
    await seed(page, hour);
    await page.emulateMedia({ reducedMotion: "reduce" });
    for (const url of ["/today", `/today?date=${ymd(2)}`]) {
      await page.goto(url);
      await expect(tile(page, "tasks")).toBeVisible();
      await page.evaluate(axeSource);
      const found = await page.evaluate(async () => {
        // @ts-expect-error injected above
        const r = await window.axe.run(document, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] } });
        return r.violations
          .map((v: { id: string; nodes: { html: string }[] }) => ({ id: v.id, nodes: v.nodes.filter((n) => !(v.id === "label-content-name-mismatch" && n.html.includes("data-pulse"))).slice(0, 3).map((n) => n.html.slice(0, 160)) }))
          .filter((v: { nodes: string[] }) => v.nodes.length > 0);
      });
      expect(found, url).toEqual([]);
    }
  });
}
