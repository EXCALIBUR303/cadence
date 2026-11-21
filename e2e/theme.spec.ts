import { expect, test, type Page } from "@playwright/test";
import { fixClock } from "./helpers";

/**
 * The Auto (sun) theme, with no location shared: times are estimated from the time zone at
 * 20° N, so 07:00 and 12:00 are day and 21:00 and 22:00 are night anywhere this runs.
 */
async function seed(page: Page, hour: number, prefs?: object) {
  await fixClock(page, hour);
  await page.goto("/dev/pulse");
  await page.getByRole("button", { name: "8 subjects · 3 exams" }).click();
  await expect(page.getByText("Seeded: 8 subjects · 3 exams")).toBeVisible();
  await page.evaluate((p) => (p ? localStorage.setItem("cadence:prefs", JSON.stringify(p)) : localStorage.removeItem("cadence:prefs")), prefs ?? null);
  await page.goto("/today");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
}

const html = (page: Page) => page.locator("html");
const at = async (page: Page, hour: number, dayOffset = 0) => {
  const d = new Date();
  d.setDate(d.getDate() + dayOffset);
  d.setHours(hour, 0, 0, 0);
  await page.clock.setFixedTime(d);
  await page.evaluate(() => window.dispatchEvent(new Event("focus"))); // ThemeClock re-reads the sun
};

test("a first visit follows the sun: light at noon, dark at 22:00, with the sun's surfaces", async ({ page }) => {
  await seed(page, 12);
  await expect(html(page)).toHaveAttribute("data-theme", "light");
  await expect(html(page)).toHaveAttribute("data-sky", /^(dawn|day|golden)$/);
  expect(await html(page).evaluate((e) => e.style.getPropertyValue("--bg"))).toMatch(/^oklch\(/);

  await at(page, 22);
  await expect(html(page)).toHaveAttribute("data-theme", "dark");
  await expect(html(page)).toHaveAttribute("data-sky", /^(dusk|night)$/);
});

for (const [hour, theme] of [[7, "light"], [21, "dark"]] as const) {
  test(`no flash: at ${hour}:00 the page is already ${theme} when the body first appears`, async ({ page }, info) => {
    await seed(page, hour);
    // record the theme at the moment <body> is inserted, i.e. before anything can paint
    await page.addInitScript(() => {
      const w = window as unknown as { __firstTheme?: string };
      new MutationObserver((_, o) => {
        if (document.body) {
          w.__firstTheme = document.documentElement.dataset.theme;
          o.disconnect();
        }
      }).observe(document, { childList: true, subtree: true });
    });
    await page.reload();
    expect(await page.evaluate(() => (window as unknown as { __firstTheme?: string }).__firstTheme)).toBe(theme);
    await info.attach(`first paint ${hour}:00`, { body: await page.screenshot(), contentType: "image/png" });
  });
}

test("in Auto the toggle holds the other theme until the next sunrise or sunset, then lets go", async ({ page }) => {
  await seed(page, 12);
  await page.getByRole("button", { name: "Switch to dark theme until sunset" }).click();
  await expect(html(page)).toHaveAttribute("data-theme", "dark");
  await expect(html(page)).toHaveAttribute("data-sky", "held");

  // still held after a reload, and still held later in the afternoon
  await page.reload();
  await expect(html(page)).toHaveAttribute("data-theme", "dark");
  await at(page, 15);
  await expect(html(page)).toHaveAttribute("data-sky", "held");

  // after sunset the hold has run out: the sun is in charge again
  await at(page, 21);
  await expect(html(page)).toHaveAttribute("data-sky", /^(dusk|night)$/);
  // …so tomorrow morning is light again, with no hold to undo
  await at(page, 9, 1);
  await expect(html(page)).toHaveAttribute("data-theme", "light");
  await expect(page.getByRole("button", { name: "Switch to dark theme until sunset" })).toBeVisible();
});

test("pressed again while holding, the toggle goes straight back to the sun", async ({ page }) => {
  await seed(page, 12);
  await page.getByRole("button", { name: "Switch to dark theme until sunset" }).click();
  await page.getByRole("button", { name: "Switch to light theme, back to the sun" }).click();
  await expect(html(page)).toHaveAttribute("data-theme", "light");
  await expect(html(page)).toHaveAttribute("data-sky", /^(dawn|day|golden)$/);
});

test("a saved Light theme is left alone at night, and Settings can switch to Auto", async ({ page }) => {
  await seed(page, 22, { theme: "light", reducedMotion: true, accent: "iris" });
  await expect(html(page)).toHaveAttribute("data-theme", "light");
  expect(await html(page).evaluate((e) => e.style.getPropertyValue("--bg"))).toBe("");

  await page.getByRole("button", { name: "Settings" }).click();
  await expect(page.getByRole("menuitemradio", { name: "Light" })).toHaveAttribute("aria-checked", "true");
  await page.getByRole("menuitemradio", { name: /Auto/ }).click();
  await expect(html(page)).toHaveAttribute("data-theme", "dark");

  await page.getByRole("button", { name: "Settings" }).click();
  await expect(page.getByTestId("sun-times")).toContainText(/Sunrise \d.*Sunset \d.*approximate/);
  await expect(page.getByRole("menuitem", { name: "Use my location for sunrise and sunset" })).toBeVisible();
  await page.keyboard.press("Escape");

  await page.reload();
  await expect(html(page)).toHaveAttribute("data-theme", "dark"); // Auto was stored
});
