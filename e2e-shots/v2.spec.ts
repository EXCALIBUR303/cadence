import { chromium, expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import { applyHomography, rectQuad, solveHomography, type Quad } from "../lib/schedule/homography";
import { samplePhoto } from "../e2e/sample-timetable";

/**
 * Gallery, V2 (PLAN_V2 §4.12): the screens the V2 stages added, and the Auto theme by day and by
 * night. Runs after capture.spec.ts (which clears docs/gallery), against the same production
 * server:  npm run build && npm run start -- -p 3101  then  npm run shots
 *
 * The clock is fixed per shot, so "day" is 12:00 and "night" 22:00 wherever this runs, and the
 * theme is Auto (it follows the sun from the time zone, no location).
 */
const BASE = process.env.BASE_URL ?? "http://localhost:3101";
const OUT = "docs/gallery";

test.describe.configure({ mode: "serial" });

async function session(hour: number, opts: { width?: number; height?: number; prefs?: object | null } = {}) {
  const browser = await chromium.launch({ channel: "chrome" });
  const ctx = await browser.newContext({ baseURL: BASE, viewport: { width: opts.width ?? 1440, height: opts.height ?? 900 }, deviceScaleFactor: 1.5 });
  const prefs = opts.prefs === undefined ? { mode: "auto", reducedMotion: false, accent: "iris" } : opts.prefs;
  await ctx.addInitScript((p) => {
    if (p && !localStorage.getItem("cadence:prefs")) localStorage.setItem("cadence:prefs", JSON.stringify(p));
    sessionStorage.setItem("cadence:entrance-played", "1"); // full-page shots don't scroll: show Today as on a second visit
  }, prefs);
  const page = await ctx.newPage();
  const d = new Date();
  d.setHours(hour, 0, 0, 0);
  await page.clock.setFixedTime(d);
  const shot = (name: string, fullPage = false) => page.screenshot({ path: `${OUT}/${name}.png`, fullPage });
  const settle = (ms = 900) => page.waitForTimeout(ms);
  const seed = async () => {
    await page.goto("/dev/pulse");
    await page.getByRole("button", { name: "8 subjects · 3 exams" }).click();
    await expect(page.getByText("Seeded: 8 subjects · 3 exams")).toBeVisible();
  };
  const finish = async () => {
    await ctx.close();
    await browser.close();
  };
  return { page, shot, settle, seed, finish };
}

test("landing page, day and night", async () => {
  for (const [hour, name] of [
    [12, "40-welcome-day"],
    [22, "41-welcome-night"],
  ] as const) {
    const s = await session(hour, { prefs: null });
    await s.page.goto("/welcome");
    await s.settle(2200);
    await s.shot(name);
    await s.finish();
  }
});

test("Today in the Auto theme: day, night, and a phone at night", async () => {
  for (const [hour, name, width] of [
    [12, "42-today-auto-day", 1440],
    [22, "43-today-auto-night", 1440],
    [22, "44-today-phone-night", 390],
  ] as const) {
    const s = await session(hour, { width, height: width < 500 ? 844 : 900 });
    await s.seed();
    await s.page.goto("/today");
    await expect(s.page.getByRole("heading", { level: 1 })).toBeVisible();
    await s.settle(1800);
    await s.shot(name, true);
    await s.finish();
  }
});

test("moving one class for one day, from the instrument", async () => {
  const s = await session(12);
  await s.seed();
  await s.page.goto("/today");
  await s.settle(1200);
  await s.page.getByLabel("Today's classes").getByRole("button").first().click();
  await s.settle(500);
  await s.page.getByRole("button", { name: /Move today/ }).click();
  await s.settle(600);
  await s.shot("45-today-move-class");
  await s.finish();
});

test("Study: subject notes, the notes drawer, ⌘F and the rail", async () => {
  const s = await session(12);
  await s.page.goto("/dev/pulse?demo=study");
  await s.page.waitForURL(/\/study\//, { timeout: 30_000 });
  await s.settle(2000);
  const bar = async (name: RegExp | string) => {
    await s.page.mouse.move(400, 10); // the bar hides while reading
    await s.page.getByRole("button", { name }).click();
  };
  await bar("PDF only (⌘\\ cycles)");
  await s.settle(600);
  await s.page.keyboard.press("ControlOrMeta+j");
  await expect(s.page.getByRole("complementary", { name: "Notes" })).toBeVisible();
  await expect(s.page.getByRole("textbox", { name: "Notes" })).toBeFocused();
  await s.settle(500); // let the drawer finish sliding in
  await s.page.keyboard.type("Carnot: efficiency depends only on the two reservoir temperatures. ");
  await s.settle(800);
  await s.shot("46-study-notes-drawer");
  await s.page.keyboard.press("ControlOrMeta+j");
  await s.settle(600);
  await s.page.keyboard.press("ControlOrMeta+f");
  await s.page.getByRole("searchbox", { name: "Find in PDF" }).fill("Carnot");
  await s.settle(1500);
  await s.page.getByRole("searchbox", { name: "Find in PDF" }).press("Enter");
  await s.settle(900);
  await s.shot("47-study-find");
  await s.page.getByRole("searchbox", { name: "Find in PDF" }).press("Escape");
  await s.page.keyboard.press("ControlOrMeta+Alt+t");
  await s.settle(1500);
  await s.shot("48-study-thumbnail-rail");
  // the subject's own notes page
  await s.page.goto("/subjects");
  await s.page.locator('main a[href^="/subjects/"]').first().click();
  await s.page.waitForURL(/\/subjects\/[^/]+$/);
  await s.page.getByRole("link", { name: "Subject notes" }).click();
  await expect(s.page.getByRole("textbox", { name: /^Notes for / })).toBeVisible();
  await s.page.getByRole("textbox", { name: /^Notes for / }).click();
  await s.page.keyboard.type("Second law, in one line: entropy of an isolated system never decreases.");
  await s.settle(900);
  await s.shot("49-subject-notes");
  await s.finish();
});

test("Schedule: four-corner alignment, a calendar file's review, and a photo read", async () => {
  test.setTimeout(120_000);
  const s = await session(12);
  await s.seed();
  // the calendar import's review table
  await s.page.goto("/schedule");
  await s.settle(900);
  await s.page.getByRole("button", { name: "Import calendar file (.ics)" }).click();
  await s.page.getByLabel("Choose a calendar file").setInputFiles({ name: "google.ics", mimeType: "text/calendar", buffer: readFileSync("tests/fixtures/ics/google.ics") });
  await expect(s.page.locator("[data-review-row]").first()).toBeVisible();
  await s.settle(1200);
  await s.page.locator("[data-review-row]").first().scrollIntoViewIfNeeded();
  await s.shot("50-schedule-ics-review");

  // the sample timetable photo, aligned by its four corners, then read
  const photo = await samplePhoto(s.page);
  await s.page.goto("/schedule");
  await s.page.getByLabel("Choose a timetable photo").setInputFiles({ name: "timetable.png", mimeType: "image/png", buffer: photo.buffer });
  await expect(s.page.getByRole("button", { name: "Done aligning" })).toBeVisible();
  const layer = (await s.page.locator("[data-trace-layer]").boundingBox())!;
  const toGrid = solveHomography(photo.body as Quad, rectQuad((layer.width / 6) * 5, layer.height))!;
  const corners = rectQuad(photo.width, photo.height).map((p) => {
    const g = applyHomography(toGrid, p);
    return { x: g.x / layer.width, y: g.y / layer.width };
  });
  await s.page.evaluate((c) => {
    const key = Object.keys(localStorage).find((k) => k.startsWith("cadence:trace:"))!;
    localStorage.setItem(key, JSON.stringify({ corners: c, opacity: 0.5 }));
  }, corners);
  await s.page.reload();
  await expect(s.page.locator("[data-trace-layer] img")).toBeVisible();
  await s.settle(900);
  await s.page.locator("[data-trace-layer]").scrollIntoViewIfNeeded();
  await s.shot("51-schedule-four-corner-alignment");
  await s.page.getByRole("button", { name: "Read the photo" }).click();
  await expect(s.page.locator("[data-review-row]").first()).toBeVisible({ timeout: 45_000 });
  await s.settle(5500); // the word boxes draw, fly into their rows and fade
  await s.page.locator("[data-review-row]").first().scrollIntoViewIfNeeded();
  await s.shot("52-schedule-photo-suggestions");
  await s.finish();
});
