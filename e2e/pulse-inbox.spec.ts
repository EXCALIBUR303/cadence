import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { fixClock, seedFreshSemester } from "./helpers";

/** The bell, the inbox popover, /pulse, and the profile menu (V3 task 12). */
const axeSource = readFileSync(require.resolve("axe-core/axe.min.js"), "utf8");

async function seedBusy(page: Page, hour = 12) {
  await fixClock(page, hour);
  await page.goto("/dev/pulse");
  await page.getByRole("button", { name: "8 subjects · 3 exams" }).click();
  await expect(page.getByText("Seeded: 8 subjects · 3 exams")).toBeVisible();
}
const bell = (page: Page) => page.getByRole("button", { name: /^Inbox/ });
const badge = (page: Page) => page.locator("header [data-unseen]");
/** On /dev/pulse: a deadline due in 100 minutes: inside its 2-hour reminder, so it is a due nudge (25 would be inside the final 30 and raise the interrupt sheet). */
async function addSoonDeadline(page: Page) {
  await page.goto("/dev/pulse");
  await page.locator("section", { hasText: "Add a deadline due in" }).getByRole("button", { name: "100 min" }).click();
  await expect(page.getByText("Deadline in 100 min")).toBeVisible();
}
const side = (page: Page) => page.locator(".shell-sidebar");

test("a fresh semester has an empty inbox and no badge", async ({ page }) => {
  await fixClock(page, 12);
  await seedFreshSemester(page);
  await expect(bell(page)).toBeVisible();
  await expect(badge(page)).toHaveCount(0);
  await bell(page).click();
  await expect(page.getByLabel("Pulse inbox")).toContainText("Nothing needs you right now");
});

test("the bell counts what is new, opening it clears the count, and a new reminder brings it back", async ({ page }) => {
  await seedBusy(page);
  await expect(badge(page)).toBeVisible();
  const n = Number(await badge(page).getAttribute("data-unseen"));
  expect(n).toBeGreaterThan(0);
  await expect(bell(page)).toHaveAccessibleName(`Inbox, ${n} new`);
  // the sidebar's Pulse item shows the same count
  await expect(side(page).locator("[data-unseen]:visible")).toHaveAttribute("data-unseen", String(n));

  await bell(page).click();
  const pop = page.getByLabel("Pulse inbox");
  await expect(pop.getByRole("heading", { name: "Now" })).toBeVisible();
  await expect(pop.getByRole("link", { name: "Open the inbox" })).toBeVisible();
  await expect(badge(page)).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(pop).toBeHidden();
  await expect(bell(page)).toBeFocused();
  await expect(bell(page)).toHaveAccessibleName("Inbox");

  // seen survives a reload
  await page.reload();
  await expect(bell(page)).toBeVisible();
  await expect(badge(page)).toHaveCount(0);

  // a deadline due soon is new, so the bell counts it
  await addSoonDeadline(page);
  await expect(badge(page)).toHaveAttribute("data-unseen", "1");
});

test("the popover has a way to the page, and the page lists every section with real actions", async ({ page }) => {
  await seedBusy(page);
  await addSoonDeadline(page);
  await bell(page).click();
  await page.getByLabel("Pulse inbox").getByRole("link", { name: "Open the inbox" }).click();
  await page.waitForURL("**/pulse");
  await expect(page.getByRole("heading", { level: 1, name: "Pulse" })).toBeVisible();
  await expect(side(page).getByRole("link", { name: /^Pulse/ })).toHaveAttribute("aria-current", "page");
  // viewing it counts as seeing it
  await expect(page.locator("[data-unseen]")).toHaveCount(0);
  const page_ = page.locator("[data-inbox='page']");
  await expect(page_.getByRole("heading", { name: "Now" })).toBeVisible();
  const rows = page_.locator("[data-inbox-item]");
  const before = await rows.count();
  expect(before).toBeGreaterThan(0);
  // a deadline can be ticked off from here
  const done = page_.getByRole("button", { name: "Mark done" }).first();
  await done.click();
  await expect(rows).toHaveCount(before - 1);
});

test("G then P goes to Pulse, and ⌘K finds it", async ({ page }) => {
  await fixClock(page, 12);
  await seedFreshSemester(page);
  await page.goto("/today");
  await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
  await page.keyboard.press("g");
  await page.keyboard.press("p");
  await page.waitForURL("**/pulse");
  await page.goto("/today");
  await page.keyboard.press("Control+k");
  await page.getByRole("combobox").fill("pulse");
  await expect(page.getByRole("option", { name: /^Pulse/ })).toBeVisible();
});

test("nudges raised during a focus block are held, in their own section", async ({ page }) => {
  await seedBusy(page);
  await addSoonDeadline(page);
  await page.getByRole("button", { name: /Focus timer: off/ }).click();
  // the flag lives in memory, so move by link (a reload would forget it)
  await side(page).getByRole("link", { name: /^Pulse/ }).click();
  await page.waitForURL("**/pulse");
  const inbox = page.locator("[data-inbox='page']");
  await expect(inbox.getByRole("heading", { name: "Held during focus" })).toBeVisible();
  // held items are not offered Snooze / Skip until the break
  await expect(inbox.locator("[data-section='held']").getByRole("button", { name: "Snooze 10m" })).toHaveCount(0);
});

test("keyboard: the bell sits between search and Quick add, Enter opens it and Escape returns focus", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await seedBusy(page);
  await page.goto("/today");
  await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
  await bell(page).focus();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: "Quick add" })).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(bell(page)).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByLabel("Pulse inbox")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(bell(page)).toBeFocused();
});

test("the profile menu is headed by the name and the semester", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await fixClock(page, 12);
  await seedFreshSemester(page);
  await page.goto("/today");
  await side(page).getByRole("button", { name: "Settings" }).click();
  const head = page.locator("[data-profile-head]");
  await expect(head).toBeVisible();
  await expect(head).toContainText(/Semester \d/);
  await expect(page.getByRole("menuitem", { name: /Keyboard shortcuts/ })).toBeVisible();
});

test("the top bar steps up to a shadow once the page has scrolled, and a focused control is never under it", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 700 });
  await seedBusy(page);
  await page.goto("/progress");
  await expect(page.locator("[data-progress]")).toBeVisible();
  const header = page.locator("header.shell-header");
  await expect(header).not.toHaveAttribute("data-scrolled", "");
  expect(await header.evaluate((el) => getComputedStyle(el).boxShadow)).toBe("none");
  await page.evaluate(() => window.scrollTo(0, 600));
  await expect(header).toHaveAttribute("data-scrolled", "");
  expect(await header.evaluate((el) => getComputedStyle(el).boxShadow)).not.toBe("none");
  // tab through to something below the fold: it lands clear of the bar
  const barBottom = (await header.boundingBox())!.height;
  await page.evaluate(() => window.scrollTo(0, 0));
  for (let i = 0; i < 40; i++) await page.keyboard.press("Tab");
  const top = await page.evaluate(() => document.activeElement?.getBoundingClientRect().top ?? 999);
  expect(top).toBeGreaterThanOrEqual(barBottom - 1);
});

test("phone: the bell is in the top bar, More has Pulse, and nothing scrolls sideways", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await seedBusy(page);
  await page.goto("/today");
  await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
  await expect(bell(page)).toBeVisible();
  const box = (await bell(page).boundingBox())!;
  expect(box.x + box.width).toBeLessThanOrEqual(390);
  await page.locator(".shell-dock").getByRole("button", { name: "More" }).click();
  await page.getByRole("menuitem", { name: /^Pulse/ }).click();
  await page.waitForURL("**/pulse");
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  await page.goto("/today");
  await bell(page).click();
  const pop = page.getByLabel("Pulse inbox");
  await expect(pop).toBeVisible();
  const p = (await pop.boundingBox())!;
  expect(p.x).toBeGreaterThanOrEqual(0);
  expect(p.x + p.width).toBeLessThanOrEqual(390);
});

for (const hour of [12, 22]) {
  test(`axe: the inbox page and the open popover at ${hour}:00 (${hour === 12 ? "light" : "dark"})`, async ({ page }) => {
    await seedBusy(page, hour);
    await addSoonDeadline(page);
    await page.emulateMedia({ reducedMotion: "reduce" });
    const run = async (label: string) => {
      await page.evaluate(axeSource);
      const found = await page.evaluate(async () => {
        // @ts-expect-error injected above
        const r = await window.axe.run(document, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] } });
        return r.violations
          .map((v: { id: string; nodes: { html: string }[] }) => ({ id: v.id, nodes: v.nodes.filter((n) => !(v.id === "label-content-name-mismatch" && n.html.includes("data-pulse"))) }))
          .filter((v: { nodes: unknown[] }) => v.nodes.length > 0)
          .map((v: { id: string; nodes: { html: string }[] }) => `${v.id}: ${v.nodes.slice(0, 2).map((n) => n.html.slice(0, 140)).join(" | ")}`);
      });
      expect(found, label).toEqual([]);
    };
    await page.goto("/pulse");
    await expect(page.locator("[data-inbox='page']")).toBeVisible();
    await run("page");
    await page.goto("/today");
    await bell(page).click();
    await expect(page.getByLabel("Pulse inbox").getByRole("heading", { name: "Now" })).toBeVisible();
    await run("popover");
  });
}
