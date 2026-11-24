import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { seedFreshSemester, uploadFirstPdf } from "./helpers";

/** Focus mode and the shared timer (V3 task 10). The clock is installed, so 25 minutes pass in an instant. */
const axeSource = readFileSync(require.resolve("axe-core/axe.min.js"), "utf8");

async function start(page: Page, path = "/today", hour = 12, ready?: () => Promise<unknown>) {
  const d = new Date();
  d.setHours(hour, 0, 0, 0);
  // pages load under a fixed clock (a reload keeps the seeded data); the clock that can be wound
  // forward is installed once the page is ready, so 25 minutes pass in an instant
  await page.clock.setFixedTime(d);
  await page.goto("/dev/pulse?demo=busy&history=28&go=/today");
  await page.waitForURL("**/today", { timeout: 30_000 });
  // wait for Today to show the seeded data before leaving it, so the seed has finished writing
  await expect(page.locator("[data-tile='tasks']")).toBeVisible();
  if (path !== "/today") await page.goto(path);
  await expect(path === "/today" ? page.locator("[data-tile='tasks']") : page.locator("[data-focus-screen]")).toBeVisible();
  await ready?.(); // wind-able timers stall a live database read that has not finished yet
  await page.clock.install({ time: d });
}
const tile = (page: Page) => page.locator("[data-tile='focus']");
const digits = (page: Page) => page.locator("[data-focus-digits] .sr-only, [data-focus-tile-time] .sr-only").first();
/** The focus rows in IndexedDB. */
const rows = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<{ completed: boolean; minutes: number; subjectId?: string; startedAt: number }[]>((resolve) => {
        const open = indexedDB.open("cadence");
        open.onsuccess = () => {
          const db = open.result;
          const all = db.transaction("focusLog").objectStore("focusLog").getAll();
          all.onsuccess = () => resolve([...all.result].sort((a, b) => a.startedAt - b.startedAt));
        };
      }),
  );

test("the Focus tile shows 25:00, and play, pause and resume work in place", async ({ page }) => {
  await start(page);
  await expect(tile(page)).toBeVisible();
  await expect(digits(page)).toHaveText("25:00");
  await expect(tile(page).locator("[data-focus-label]")).toHaveText("Deep work");
  await tile(page).getByRole("button", { name: "Start focus" }).click();
  await page.clock.fastForward(61_000);
  await expect(digits(page)).toHaveText("23:59");
  await tile(page).getByRole("button", { name: "Pause focus" }).click();
  await expect(tile(page).locator("[data-focus-label]")).toHaveText("Paused");
  await page.clock.fastForward(5 * 60_000);
  await expect(digits(page)).toHaveText("23:59"); // paused: it does not move
  await tile(page).getByRole("button", { name: "Resume focus" }).click();
  await expect(tile(page).locator("[data-focus-label]")).toHaveText("Deep work");
});

test("Reset on the tile returns to 25:00 and logs what ran as stopped early, not as a block", async ({ page }) => {
  await start(page);
  await tile(page).getByRole("button", { name: "Start focus" }).click();
  await page.clock.fastForward(90_000);
  await tile(page).getByRole("button", { name: "Reset the focus timer" }).click();
  await expect(digits(page)).toHaveText("25:00");
  await expect(tile(page).getByRole("button", { name: "Start focus" })).toBeVisible();
  const log = await rows(page);
  expect(log[log.length - 1]).toMatchObject({ completed: false, minutes: 1 });
});

test("a block started on Today is running on /focus, chrome hidden, and Esc returns", async ({ page }) => {
  await start(page);
  await tile(page).getByRole("button", { name: "Start focus" }).click();
  await page.clock.fastForward(5 * 60_000);
  await tile(page).getByRole("link", { name: "Open focus mode" }).first().click();
  await page.waitForURL("**/focus");
  await expect(page.locator("[data-focus-screen]")).toBeVisible();
  await expect(page.locator("[data-focus-dial]")).toHaveAttribute("data-phase", "focus");
  await expect(digits(page)).toHaveText(/^(19:5\d|20:00)$/);
  // distraction-free: no header, no bottom dock, no sidebar
  // (the shell slides its chrome away and fades it, as it does for Study)
  await expect(page.locator(".shell-header")).toHaveAttribute("aria-hidden", "true");
  await expect(page.locator(".shell-dock")).toHaveAttribute("aria-hidden", "true");
  await page.keyboard.press("Escape");
  await page.waitForURL("**/today");
  await expect(tile(page).locator("[data-focus-label]")).toHaveText("Deep work"); // still running
});

test("a finished block: the arc closes, the ink check draws, the message says which block, the break runs, and one row is logged", async ({ page }) => {
  await start(page, "/focus");
  const before = (await rows(page)).length;
  await page.getByRole("button", { name: "Start", exact: true }).click();
  await expect(page.locator("[data-focus-dial]")).toHaveAttribute("data-phase", "focus");
  await page.clock.fastForward(25 * 60_000 + 2000);
  await expect(page.locator("[data-focus-dial]")).toHaveAttribute("data-phase", "break");
  await expect(page.locator("[data-focus-message]")).toHaveText("Block 1 of 4 done. Take five.");
  await expect(page.locator("[data-ink-check]")).toBeVisible();
  await expect(page.locator("[data-track]")).toHaveAttribute("data-done", "1");
  const log = await rows(page);
  expect(log.length).toBe(before + 1);
  expect(log[log.length - 1]).toMatchObject({ completed: true, minutes: 25 });
  // the break ends on its own, and the next block is the student's choice
  await page.clock.fastForward(5 * 60_000);
  await expect(page.locator("[data-focus-dial]")).toHaveAttribute("data-phase", "idle");
  await expect(digits(page)).toHaveText("25:00");
  await page.getByRole("button", { name: "Start", exact: true }).click();
  await page.clock.fastForward(25 * 60_000 + 2000);
  await expect(page.locator("[data-focus-message]")).toHaveText("Block 2 of 4 done. Take five.");
  await expect(page.locator("[data-track] [data-pip='done']")).toHaveCount(2);
});

test("Skip break returns to a ready timer without logging anything", async ({ page }) => {
  await start(page, "/focus");
  await page.getByRole("button", { name: "Start", exact: true }).click();
  await page.clock.fastForward(25 * 60_000 + 1000);
  const n = (await rows(page)).length;
  await page.getByRole("button", { name: "Skip break" }).click();
  await expect(page.locator("[data-focus-dial]")).toHaveAttribute("data-phase", "idle");
  expect((await rows(page)).length).toBe(n);
});

test("the block is logged against the subject and PDF chosen in the picker", async ({ page }) => {
  const subject = page.getByLabel("Subject");
  await start(page, "/focus", 12, () => expect.poll(() => subject.locator("option").count()).toBeGreaterThan(1));
  const chosen = await subject.evaluate((el: HTMLSelectElement) => {
    el.value = el.options[1].value;
    el.dispatchEvent(new Event("change", { bubbles: true }));
    return el.value;
  });
  await expect(subject).toHaveValue(chosen);
  await expect(page.getByLabel("PDF (optional)")).toBeEnabled();
  await page.getByRole("button", { name: "Start", exact: true }).click();
  await expect(page.getByLabel("Subject")).toBeDisabled(); // locked while a block runs
  await page.clock.fastForward(25 * 60_000 + 1000);
  const log = await rows(page);
  expect(log[log.length - 1]).toMatchObject({ completed: true, subjectId: chosen });
});

test("Study's timer is a popover with Start, Pause, Reset and Open focus mode, and the same timer", async ({ page }) => {
  await seedFreshSemester(page);
  const card = await uploadFirstPdf(page, "Timer notes", 20);
  await card.click();
  await page.waitForURL(/\/study\//);
  const timer = page.locator("[data-focus-timer]");
  await expect(timer).toHaveAttribute("data-focus-timer", "idle", { timeout: 20_000 });
  await timer.click();
  await page.getByRole("button", { name: "Start", exact: true }).click();
  await expect(timer).toHaveAttribute("data-focus-timer", "focus");
  await page.getByRole("button", { name: "Pause" }).click();
  await expect(timer).toHaveAttribute("data-focus-timer", "paused");
  await page.getByRole("link", { name: "Open focus mode" }).click();
  await page.waitForURL("**/focus");
  await expect(page.locator("[data-focus-dial]")).toHaveAttribute("data-phase", "paused"); // a block started in Study shows here
  await page.getByRole("button", { name: "Reset" }).click();
  await expect(page.locator("[data-focus-dial]")).toHaveAttribute("data-phase", "idle");
});

test("a reload mid-block keeps the block (it is saved for the tab)", async ({ page }) => {
  await start(page, "/focus");
  await page.getByRole("button", { name: "Start", exact: true }).click();
  await page.clock.fastForward(60_000);
  await page.reload();
  await expect(page.locator("[data-focus-dial]")).toHaveAttribute("data-phase", "focus");
});

test.describe("reduced motion", () => {
  test.use({ reducedMotion: "reduce" });
  test("the arc has no tween: it is redrawn each second with no transition, and the check is simply there", async ({ page }) => {
    await start(page, "/focus");
    await page.getByRole("button", { name: "Start", exact: true }).click();
    const arc = page.locator("[data-arc]");
    expect(await arc.evaluate((el) => getComputedStyle(el).transitionDuration)).toMatch(/^0s(, 0s)*$/);
    await page.clock.fastForward(25 * 60_000 + 1000);
    await expect(page.locator("[data-ink-check]")).toBeVisible();
  });
});

test("the focus screen at 390px: no sideways scroll, dial and controls inside the screen", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await start(page, "/focus");
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  const dial = (await page.locator("[data-focus-dial]").boundingBox())!;
  expect(dial.x).toBeGreaterThanOrEqual(0);
  expect(dial.x + dial.width).toBeLessThanOrEqual(390);
});

for (const hour of [12, 22]) {
  test(`axe: /focus (idle, running and after a block) at ${hour}:00`, async ({ page }) => {
    await start(page, "/focus", hour);
    await expect(page).toHaveTitle(/Focus/);
    const audit = async (label: string) => {
      // let any page fade finish: a screen caught mid-fade has blended colours
      await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== "running"), null, { timeout: 5000 }).catch(() => undefined);
      await page.evaluate(axeSource);
      const found = await page.evaluate(async () => {
        // @ts-expect-error injected above
        const r = await window.axe.run(document, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] } });
        return r.violations.map((v: { id: string; nodes: { html: string; any?: { message: string }[] }[] }) => `${v.id}: ${v.nodes.slice(0, 2).map((n) => n.html.slice(0, 140) + " :: " + (n.any?.[0]?.message ?? "")).join(" | ")}`);
      });
      expect(found, label).toEqual([]);
    };
    await audit("idle");
    await page.getByRole("button", { name: "Start", exact: true }).click();
    await audit("running");
    await page.clock.fastForward(25 * 60_000 + 1000);
    await expect(page.locator("[data-ink-check]")).toBeVisible();
    await audit("after a block");
  });
}
