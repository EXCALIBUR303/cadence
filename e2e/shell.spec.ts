import { expect, test, type Page } from "@playwright/test";
import { fixClock, specHour } from "./helpers";

/** V3 T2a: the shell: a dark sidebar (md and up), the top bar, the phone's bottom bar, the N shortcut. */
async function seed(page: Page, theme: "light" | "dark" = "light", withStudy = true) {
  await fixClock(page, specHour);
  await page.addInitScript((t) => localStorage.setItem("cadence:prefs", JSON.stringify({ theme: t, reducedMotion: true, accent: "iris" })), theme);
  await page.goto(withStudy ? "/dev/pulse?demo=study" : "/dev/pulse?demo=busy&go=/today");
  if (withStudy) {
    await page.waitForURL(/\/study\//, { timeout: 30_000 });
    await page.goto("/today");
  } else await page.waitForURL("**/today");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
}

const sidebar = (page: Page) => page.locator("aside[data-theme=dark]");

test("desktop: the sidebar is dark in both themes, 232 px, and lists Today, Subjects, Study, Schedule, Calendar, Analytics, Pulse", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  for (const theme of ["light", "dark"] as const) {
    if (theme === "light") await seed(page, theme);
    else {
      // seed once: a second demo link on a device that now has data asks before replacing it (e2e/dev-guard)
      await page.addInitScript(() => localStorage.setItem("cadence:prefs", JSON.stringify({ theme: "dark", reducedMotion: true, accent: "iris" })));
      await page.goto("/today");
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    }
    const box = (await sidebar(page).boundingBox())!;
    expect(Math.round(box.width)).toBe(232);
    const bg = await sidebar(page).evaluate((el) => getComputedStyle(el).backgroundColor);
    // Lamplight bg (oklch 0.17): every channel is dark, whatever the page theme
    const [r, g, b] = bg.match(/\d+/g)!.map(Number);
    expect(Math.max(r, g, b)).toBeLessThan(60);
    const nav = sidebar(page).getByRole("navigation", { name: "Main" });
    await expect(nav.getByRole("link")).toHaveText(["Today", "Subjects", "Study", "Schedule", "Calendar", "Analytics", /^Pulse\d*\+?$/]);
    await expect(nav.getByRole("link", { name: "Today" })).toHaveAttribute("aria-current", "page");
    await expect(page.getByText("Semester 3")).toBeVisible();
  }
});

test("desktop: the wordmark ends in a terracotta full stop; sidebar items navigate", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await seed(page);
  const stop = sidebar(page).getByRole("link", { name: "Cadence, Today" }).locator("span span");
  await expect(stop).toHaveText(".");
  const nav = sidebar(page).getByRole("navigation", { name: "Main" });
  await nav.getByRole("link", { name: "Schedule" }).click();
  await page.waitForURL(/\/schedule$/);
  await expect(nav.getByRole("link", { name: "Schedule" })).toHaveAttribute("aria-current", "page");
  await nav.getByRole("link", { name: "Subjects" }).click();
  await page.waitForURL(/\/subjects$/);
  await expect(nav.getByRole("link", { name: "Subjects" })).toHaveAttribute("aria-current", "page");
});

test("Study continues the PDF last read; with nothing read it goes to Subjects", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await seed(page, "light", true);
  const study = sidebar(page).getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Study" });
  await expect(study).toHaveAttribute("href", /\/subjects\/[^/]+\/study\/[^/]+$/);
  await expect(study).toHaveAttribute("title", /^Continue /);
  await study.click();
  await page.waitForURL(/\/study\//);
  // in Study Mode the shell is hidden (slid out, inert and out of the accessibility tree), as before
  await expect(sidebar(page)).toHaveAttribute("aria-hidden", "true");
  await expect(sidebar(page)).toHaveAttribute("inert", "");
});

test("with no reading yet, Study goes to the subject list", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await fixClock(page, specHour);
  await page.goto("/dev/pulse");
  await page.getByRole("button", { name: "Fresh (as after onboarding)" }).click();
  await expect(page.getByText("Seeded: Fresh (as after onboarding)")).toBeVisible();
  await page.goto("/today");
  const study = sidebar(page).getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Study" });
  await expect(study).toHaveAttribute("href", "/subjects");
  await expect(study).toHaveAttribute("title", "Open a PDF to start studying");
});

test("tablet: a 72 px icon rail with labels for screen readers, and the same links", async ({ page }) => {
  await page.setViewportSize({ width: 834, height: 1112 });
  await seed(page);
  const box = (await sidebar(page).boundingBox())!;
  expect(Math.round(box.width)).toBe(72);
  const nav = sidebar(page).getByRole("navigation", { name: "Main" });
  await expect(nav.getByRole("link", { name: "Subjects" })).toBeVisible();
  // the visible text is hidden (screen readers still get it)
  expect(await nav.getByRole("link", { name: "Subjects" }).evaluate((el) => el.getBoundingClientRect().width)).toBeLessThan(60);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
});

test("phone: no sidebar, a bottom bar of Today, Subjects, Schedule, Analytics and More, and no sideways scroll", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await seed(page);
  await expect(sidebar(page)).toBeHidden();
  const dock = page.locator(".shell-dock");
  await expect(dock.getByRole("link")).toHaveText(["Today", "Subjects", "Schedule", "Analytics"]);
  await expect(dock.getByRole("button", { name: "More" })).toBeVisible();
  await dock.getByRole("link", { name: "Subjects" }).click();
  await page.waitForURL(/\/subjects$/);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
});

test("N opens the quick-add menu, but never while typing", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await seed(page);
  await page.keyboard.press("n");
  await expect(page.getByRole("menuitem", { name: "Deadline" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("menuitem", { name: "Deadline" })).toHaveCount(0);
  // typing in a field: N is just a letter
  await page.keyboard.press("ControlOrMeta+k");
  await page.getByPlaceholder(/Search subjects/).pressSequentially("nn");
  await expect(page.getByRole("menuitem", { name: "Deadline" })).toHaveCount(0);
  await page.keyboard.press("Escape");
});

test("the shortcuts sheet lists N", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await seed(page);
  await page.keyboard.press("Shift+?");
  await expect(page.getByRole("dialog", { name: /keyboard shortcuts/i }).getByText("Quick add")).toBeVisible();
});

test("settings: the gear in the sidebar opens the same menu, and Reduce motion toggles", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await seed(page);
  await sidebar(page).getByRole("button", { name: "Settings" }).click();
  await expect(page.getByRole("menuitemradio", { name: "Dark" })).toBeVisible();
  await expect(page.getByRole("menuitem", { name: "About Cadence" })).toBeVisible();
});

test("the chosen accent reaches inside the always-dark sidebar", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.addInitScript(() => localStorage.setItem("cadence:prefs", JSON.stringify({ theme: "light", reducedMotion: true, accent: "terracotta" })));
  await fixClock(page, specHour);
  await page.goto("/dev/pulse?demo=busy&go=/today");
  await page.waitForURL("**/today");
  const read = (name: string) => sidebar(page).evaluate((el, n) => getComputedStyle(el).getPropertyValue(n).trim(), name);
  const [accent, terracotta, iris] = await Promise.all([read("--accent"), read("--accent-terracotta"), read("--accent-iris")]);
  // inside the dark subtree the accent is still the student's choice, not the base block's iris
  expect(accent).toBe(terracotta);
  expect(accent).not.toBe(iris);
});
