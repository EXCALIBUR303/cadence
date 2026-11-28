import { expect, test, type Page } from "@playwright/test";
import { format } from "date-fns";

/**
 * The production landing being built: the square Desk (docs/v3/LANDING-DESK-GATE.md, step 1).
 * No frozen clock where the intro must play: GSAP reads Date.now() and would never advance.
 */
const landing = (page: Page) => page.locator('[data-landing="desk-gate"]');
const done = (page: Page) => expect(landing(page)).toHaveAttribute("data-intro", "done", { timeout: 12_000 });

/** the rotation of an element's transform, in degrees (0 for none) */
const rotation = (page: Page, sel: string) =>
  page.locator(sel).evaluate((el) => {
    const t = getComputedStyle(el).transform;
    if (t === "none") return 0;
    const [a, b] = t.match(/matrix\(([^)]+)\)/)![1].split(",").map(Number);
    return Math.round(Math.atan2(b, a) * (180 / Math.PI) * 100) / 100;
  });

test("it loads square: nothing is tilted once the intro is over, the page writes a labelled sample, no sideways scroll", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto("/welcome/desk-gate");
  await expect(page.getByRole("heading", { level: 1, name: "A focused semester." })).toBeVisible();
  await done(page);
  for (const part of ["notebook", "sticky", "pencil", "books"]) expect(await rotation(page, `[data-desk='${part}']`), part).toBe(0);
  const stage = page.locator("[data-stage]");
  await expect(stage.getByText("A sample day")).toBeVisible();
  await expect(stage.getByText(format(new Date(), "d MMMM"))).toBeVisible();
  await expect(stage.getByText(/Sample data/i)).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  expect(errors).toEqual([]);
});

test("the desk is interactive: the page turns to the week and back, the sticky note shows the deadline, the lamp switches, the pencil rolls", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/welcome/desk-gate");
  await done(page);
  const stage = page.locator("[data-stage]");

  await page.getByRole("button", { name: "Turn the page to this week" }).click();
  await expect(stage.getByText("A sample week")).toBeVisible();
  await expect(stage.getByText("Exams ahead")).toBeVisible();
  await page.getByRole("button", { name: "Turn the page back to today" }).press("ArrowLeft");
  await expect(stage.getByText("A sample day")).toBeVisible();

  const sticky = page.getByRole("button", { name: "Sticky note: show the next deadline" });
  await sticky.click();
  await expect(page.getByRole("button", { name: "Sticky note: show the date" })).toHaveAttribute("aria-pressed", "true");
  await expect(stage.getByText("Sample deadline", { exact: true })).toBeVisible();

  const lamp = page.getByRole("button", { name: "Desk lamp" });
  await expect(lamp).toHaveAttribute("aria-pressed", "true");
  await lamp.click();
  await expect(lamp).toHaveAttribute("aria-pressed", "false");

  const pencil = page.getByRole("slider", { name: "Pencil" });
  await pencil.focus();
  await page.keyboard.press("ArrowRight");
  await expect(pencil).toHaveAttribute("aria-valuenow", "24");
});

test("reduced motion: the finished desk at once, the tagline in place, the arch already in the margin", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/welcome/desk-gate?motion=reduced");
  await expect(landing(page)).toHaveAttribute("data-intro", "done", { timeout: 2000 });
  // regression: the tagline's words used to stay 70 % low under reduced motion (a double build at hydration)
  for (const t of await page.locator("[data-word]").evaluateAll((els) => els.map((e) => getComputedStyle(e).transform))) expect(["none", "matrix(1, 0, 0, 1, 0, 0)"]).toContain(t);
  const offsets = await page.locator("[data-doodle-line]").evaluateAll((els) => els.map((e) => Number(getComputedStyle(e).strokeDashoffset.replace("px", ""))));
  expect(offsets.length).toBe(3);
  for (const o of offsets) expect(o).toBe(0);
});

test("a device with a semester gets its own day and deadline, not the sample", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/dev/pulse?demo=busy&go=/welcome/desk-gate");
  await page.waitForURL("**/welcome/desk-gate", { timeout: 30_000 });
  await done(page);
  const stage = page.locator("[data-stage]");
  await expect(stage.getByText("Today", { exact: true })).toBeVisible();
  await expect(stage.getByText(/Sample data/i)).toHaveCount(0);
  await page.getByRole("button", { name: "Sticky note: show the next deadline" }).click();
  await expect(stage.getByText("Next deadline", { exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "Open your semester" }).first()).toBeVisible();
});

test("phone: one page, no lamp, no sideways scroll, and the page still turns", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/welcome/desk-gate");
  await done(page);
  await expect(page.getByRole("button", { name: "Desk lamp" })).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  await page.getByRole("button", { name: "Turn the page to this week" }).click();
  await expect(page.locator("[data-stage]").getByText("A sample week")).toBeVisible();
});

test("the gallery offers it as Desk → Gate, apart from the four", async ({ page }) => {
  await page.goto("/dev/landings");
  await page.getByRole("radio", { name: "Desk → Gate", exact: true }).click();
  await expect(page.locator("iframe")).toHaveAttribute("src", "/welcome/desk-gate");
  await expect(page.getByRole("region", { name: "The four, side by side" }).getByRole("listitem")).toHaveCount(4);
});
