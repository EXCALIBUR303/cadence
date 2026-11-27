import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { fixClock, seedFreshSemester } from "./helpers";

/** Schedule's Calendar: Week and Month, the now line, the stepper, the day popover (V3 task 13). */
const axeSource = readFileSync(require.resolve("axe-core/axe.min.js"), "utf8");

async function seed(page: Page, path = "/schedule", hour = 12) {
  await fixClock(page, hour);
  await page.goto("/dev/pulse");
  await page.getByRole("button", { name: "8 subjects · 3 exams" }).click();
  await expect(page.getByText("Seeded: 8 subjects · 3 exams")).toBeVisible();
  await page.goto(path);
  await expect(page.getByRole("heading", { level: 1, name: "Schedule" })).toBeVisible();
}
const side = (page: Page) => page.locator(".shell-sidebar");
const label = (page: Page) => page.locator("[data-period-label]:visible");
const today = () => { const d = new Date(); d.setHours(12, 0, 0, 0); return d; };
const month = (d: Date) => d.toLocaleString("en-GB", { month: "long", year: "numeric" });
const cell = (page: Page, date: string) => page.locator(`[data-month] [data-date='${date}']`);
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

test("Schedule opens on the Calendar tab in Week view, with a real date on every column", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await seed(page);
  await expect(page.getByRole("radio", { name: "Calendar", exact: true })).toBeChecked();
  await expect(page.getByRole("radio", { name: "Week", exact: true })).toBeChecked();
  const heads = page.locator("[data-col-date]");
  expect(await heads.count()).toBeGreaterThanOrEqual(5);
  const first = new Date((await heads.first().getAttribute("data-col-date"))! + "T12:00:00");
  expect(first.getDay()).toBe(1); // Monday first
  await expect(page.locator(`[data-col-date='${iso(today())}']`)).toHaveAttribute("aria-current", "date");
});

test("a red now line sits on today's column, and only in this week", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await seed(page);
  const line = page.locator("[data-now-line]");
  // the line is on today's column when that column is in the grid (the grid hides days with no class)
  if ((await page.locator(`[data-col-date='${iso(today())}']`).count()) === 0) {
    await expect(line).toHaveCount(0);
    return;
  }
  await expect(line).toBeVisible();
  const col = (await page.locator(`[data-col-date='${iso(today())}']`).boundingBox())!;
  const l = (await line.boundingBox())!;
  expect(Math.abs(l.x - col.x)).toBeLessThan(40);
  expect(l.width).toBeLessThan(col.width + 4);
  // transform only: the line is placed with translateY, not `top`
  expect(await line.locator("> div").evaluate((el) => getComputedStyle(el).transform)).not.toBe("none");
  // next week: no line (it belongs to the week that holds now)
  await page.getByRole("button", { name: "Next week" }).first().click();
  await expect(line).toHaveCount(0);
});

test("no now line outside the grid's hours", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await seed(page, "/schedule", 23);
  await expect(page.getByRole("radio", { name: "Week", exact: true })).toBeChecked();
  await expect(page.locator("[data-now-line]")).toHaveCount(0);
});

test("the stepper moves the visible week, and one tap returns", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await seed(page);
  const l0 = await label(page).textContent();
  const first0 = await page.locator("[data-col-date]").first().getAttribute("data-col-date");
  await page.getByRole("button", { name: "Next week" }).first().click();
  await page.waitForURL(/date=/);
  expect(await label(page).textContent()).not.toBe(l0);
  const first1 = await page.locator("[data-col-date]").first().getAttribute("data-col-date");
  expect((new Date(first1! + "T12:00:00").getTime() - new Date(first0! + "T12:00:00").getTime()) / 86_400_000).toBe(7);
  await page.getByRole("button", { name: "This week" }).click();
  await expect(page).not.toHaveURL(/date=/);
  expect(await label(page).textContent()).toBe(l0);
  // ArrowLeft inside it steps back one week
  await page.getByRole("button", { name: "Previous week" }).first().focus();
  await page.keyboard.press("ArrowLeft");
  await page.waitForURL(/date=/);
});

test("Month: six Monday-first weeks, today marked, real dots, and the stepper moves months", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await seed(page, "/schedule?tab=calendar&view=month");
  await expect(page.getByRole("radio", { name: "Month", exact: true })).toBeChecked();
  await expect(page.locator("[data-month] [role=gridcell]")).toHaveCount(42);
  await expect(page.getByRole("grid", { name: month(today()) })).toBeVisible();
  await expect(page.locator("[data-month] [data-today]")).toHaveAttribute("data-date", iso(today()));
  await expect(page.locator("[data-month] [data-dot='class']").first()).toBeVisible();
  // a cell says in words what its dots mean
  expect(await cell(page, iso(today())).getAttribute("aria-label")).toMatch(/^\w+day \d+ \w+: /);
  const next = new Date(today().getFullYear(), today().getMonth() + 1, 1);
  await page.getByRole("button", { name: "Next month" }).first().click();
  await expect(page.getByRole("grid", { name: month(next) })).toBeVisible();
  await expect(label(page)).toHaveText(month(next));
  await page.getByRole("button", { name: "This month" }).click();
  await expect(page.getByRole("grid", { name: month(today()) })).toBeVisible();
});

test("Month: a click opens that day in Week, scrolled to and marked", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await seed(page, "/schedule?tab=calendar&view=month");
  const t = today();
  const target = new Date(t.getFullYear(), t.getMonth(), t.getDate() + (t.getDate() > 20 ? -7 : 7), 12);
  const date = iso(target);
  // the target may sit in an adjacent month's cells: it is still in the 42
  await cell(page, date).click();
  await page.waitForURL(new RegExp(`date=${date}`));
  await expect(page.getByRole("radio", { name: "Week", exact: true })).toBeChecked();
  await expect(page.locator("[data-month]")).toHaveCount(0);
  const dow = target.getDay();
  if (dow >= 1 && dow <= 5) await expect(page.locator(`[data-col-date='${date}'][data-selected]`)).toBeVisible();
});

test("Month: Enter lists the day in a popover, Escape closes it and focus comes back", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await seed(page, "/schedule?tab=calendar&view=month");
  const c = cell(page, iso(today()));
  await c.focus();
  await page.keyboard.press("Enter");
  const pop = page.locator("[data-day-popover]");
  await expect(pop).toBeVisible();
  await expect(pop.getByRole("heading", { level: 3 })).toContainText(today().toLocaleString("en-GB", { weekday: "long" }));
  await expect(pop.getByRole("button", { name: "Open in Week" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(pop).toBeHidden();
  await expect(c).toBeFocused();
  // "Open in Week" from the popover
  await page.keyboard.press("Enter");
  await pop.getByRole("button", { name: "Open in Week" }).click();
  await expect(page.getByRole("radio", { name: "Week", exact: true })).toBeChecked();
});

test("Month: arrow keys move between days, one tab stop", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await seed(page, "/schedule?tab=calendar&view=month");
  const t = today();
  const c = cell(page, iso(t));
  await c.focus();
  await page.keyboard.press("ArrowRight");
  const nx = new Date(t.getFullYear(), t.getMonth(), t.getDate() + 1, 12);
  await expect(cell(page, iso(nx))).toBeFocused();
  await page.keyboard.press("ArrowDown");
  const dn = new Date(t.getFullYear(), t.getMonth(), t.getDate() + 8, 12);
  await expect(cell(page, iso(dn))).toBeFocused();
  expect(await page.locator("[data-month] button[tabindex='0']").count()).toBe(1);
});

test("Month on touch: a long press opens the day popover", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await seed(page, "/schedule?tab=calendar&view=month");
  const c = cell(page, iso(today()));
  await c.dispatchEvent("pointerdown", { pointerType: "touch", pointerId: 7, isPrimary: true });
  await page.waitForTimeout(650);
  await expect(page.locator("[data-day-popover]")).toBeVisible();
});

test("the sidebar's Calendar item opens the Month view, and Schedule the Week", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await seed(page);
  const cal = side(page).getByRole("link", { name: "Calendar" });
  const sched = side(page).getByRole("link", { name: "Schedule" });
  await expect(cal).toHaveAttribute("href", "/schedule?tab=calendar&view=month");
  await expect(sched).toHaveAttribute("aria-current", "page");
  await cal.click();
  await expect(page.locator("[data-month]")).toBeVisible();
  await expect(cal).toHaveAttribute("aria-current", "page");
  await expect(sched).not.toHaveAttribute("aria-current", "page");
  await sched.click();
  await expect(page.locator("[data-col-date]").first()).toBeVisible();
  await expect(sched).toHaveAttribute("aria-current", "page");
});

test("the tab is in the URL: ?tab=exams opens Exams, and the Exams tab keeps it", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await seed(page, "/schedule?tab=exams");
  await expect(page.getByRole("radio", { name: "Exams", exact: true })).toBeChecked();
  await expect(page.locator("[data-period-stepper]")).toHaveCount(0); // no period to move on this tab
  await page.getByRole("radio", { name: "Deadlines" }).click();
  await expect(page).toHaveURL(/tab=deadlines/);
  await page.getByRole("radio", { name: "Calendar", exact: true }).click();
  await expect(page).not.toHaveURL(/tab=/);
});

test("phone: the stepper is in the page, Calendar is in More, and the month fits", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await seed(page);
  await expect(page.locator("[data-period-stepper]:visible")).toHaveCount(1);
  expect(await page.locator("header [data-period-stepper]:visible").count()).toBe(0);
  await page.locator(".shell-dock").getByRole("button", { name: "More" }).click();
  await page.getByRole("menuitem", { name: "Calendar" }).click();
  await expect(page.locator("[data-month]")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  const box = (await cell(page, iso(today())).boundingBox())!;
  expect(box.width).toBeGreaterThanOrEqual(44);
  expect(box.height).toBeGreaterThanOrEqual(44);
});

test("an empty timetable still draws a Month grid, saying nothing is scheduled", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await fixClock(page, 12);
  await seedFreshSemester(page);
  await page.goto("/schedule?tab=calendar&view=month");
  await expect(page.locator("[data-month] [role=gridcell]")).toHaveCount(42);
  await expect(page.locator("[data-month] [data-dot]")).toHaveCount(0);
  expect(await cell(page, iso(today())).getAttribute("aria-label")).toContain("nothing scheduled");
});

for (const hour of [12, 22]) {
  test(`axe: Week, Month and the day popover at ${hour}:00 (${hour === 12 ? "light" : "dark"})`, async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await seed(page, "/schedule", hour);
    await page.emulateMedia({ reducedMotion: "reduce" });
    const run = async (name: string) => {
      await page.evaluate(axeSource);
      const found = await page.evaluate(async () => {
        // @ts-expect-error injected above
        const r = await window.axe.run(document, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] } });
        return r.violations
          .map((v: { id: string; nodes: { html: string }[] }) => ({ id: v.id, nodes: v.nodes.filter((n) => !(v.id === "label-content-name-mismatch" && n.html.includes("data-pulse"))) }))
          .filter((v: { nodes: unknown[] }) => v.nodes.length > 0)
          .map((v: { id: string; nodes: { html: string }[] }) => `${v.id}: ${v.nodes.slice(0, 2).map((n) => n.html.slice(0, 140)).join(" | ")}`);
      });
      expect(found, name).toEqual([]);
    };
    await expect(page.locator("[data-col-date]").first()).toBeVisible();
    await run("week");
    await page.getByRole("radio", { name: "Month", exact: true }).click();
    await expect(page.locator("[data-month]")).toBeVisible();
    await page.waitForTimeout(500); // the segmented pill finishes sliding, so the label colour has settled
    await run("month");
    await cell(page, iso(today())).focus();
    await page.keyboard.press("Enter");
    await expect(page.locator("[data-day-popover]")).toBeVisible();
    await run("popover");
  });
}
