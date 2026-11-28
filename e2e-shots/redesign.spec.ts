import { chromium, expect, test, type Browser, type Page } from "@playwright/test";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { makeSamplePdf } from "../lib/dev/sample-pdf";

/**
 * Redesign review shots: every important screen in light AND dark, Today at four widths.
 *   STAGE=1 npx playwright test -c playwright.shots.config.ts redesign
 * → docs/redesign/shots/stage-1/*.png  (production server on :3101, like the gallery)
 * Short independent stages: a browser that lives past ~30 s gets killed in this environment.
 */
const BASE = process.env.BASE_URL ?? "http://localhost:3101";
const OUT = `docs/redesign/shots/stage-${process.env.STAGE ?? "wip"}`;
const THEMES = ["light", "dark"] as const;
type Theme = (typeof THEMES)[number];
const pdf = (title: string, pages: number) => ({ name: `${title}.pdf`, mimeType: "application/pdf", buffer: Buffer.from(makeSamplePdf({ title, pages, prose: true })) });

test.describe.configure({ mode: "serial" });
test.beforeAll(() => mkdirSync(OUT, { recursive: true }));

async function session(width = 1440, height = 900) {
  const browser: Browser = await chromium.launch({ channel: "chrome" });
  const tmp = mkdtempSync(join(tmpdir(), "cadence-redesign-"));
  const ctx = await browser.newContext({ baseURL: BASE, viewport: { width, height }, deviceScaleFactor: 1.5 });
  const page: Page = await ctx.newPage();
  const settle = (ms = 900) => page.waitForTimeout(ms);
  const shot = (name: string, fullPage = false) => page.screenshot({ path: `${OUT}/${name}.png`, fullPage });
  const go = async (path: string, ms = 1400) => {
    await page.goto(path);
    await settle(ms);
  };
  const setTheme = (theme: Theme) => page.evaluate((t) => localStorage.setItem("cadence:prefs", JSON.stringify({ theme: t, reducedMotion: false, accent: "iris" })), theme);
  const seed = async (label: string) => {
    await go("/dev/pulse", 500);
    await page.getByRole("button", { name: "Hold to wipe all data" }).focus();
    await page.keyboard.down(" ");
    await page.waitForTimeout(1300);
    await page.keyboard.up(" ");
    await expect(page.getByText("Wiped", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: label }).click();
    await expect(page.getByText(`Seeded: ${label}`)).toBeVisible();
  };
  const finish = async () => {
    await page.close();
    await ctx.close();
    await browser.close();
    rmSync(tmp, { recursive: true, force: true });
  };
  return { page, settle, shot, go, setTheme, seed, finish };
}

for (const theme of THEMES) {
  test(`today at four widths · ${theme}`, async () => {
    const s = await session();
    await s.seed("8 subjects · 3 exams");
    await s.setTheme(theme);
    await s.go("/today", 2200);
    await s.shot(`today-${theme}-1440`, true);
    // a Register row hovered (linked highlighting), then opened in place
    const row = s.page.locator("ul > li [data-subject] a[href^='/subjects/']").first();
    await row.hover();
    await s.settle(600);
    await s.shot(`register-hover-${theme}`, true);
    await s.page.getByRole("button", { name: /^Expand / }).first().click();
    await s.settle(700);
    await s.shot(`register-open-${theme}`, true);
    await s.page.getByRole("button", { name: /^Collapse / }).first().click();
    // the Ledger: filtered to Overdue, then a deadline's details open
    const ledger = s.page.getByRole("complementary", { name: "Exams and deadlines" });
    await ledger.getByRole("radio", { name: /^Overdue/ }).click();
    await s.settle(500);
    await ledger.screenshot({ path: `${OUT}/ledger-overdue-${theme}.png` });
    await ledger.getByRole("radio", { name: /^All/ }).click();
    await ledger.locator('button[aria-haspopup="dialog"]').first().click();
    await s.settle(500);
    await s.shot(`ledger-details-${theme}`);
    await s.page.keyboard.press("Escape");
    await s.page.keyboard.press("Shift+?");
    await s.settle(500);
    await s.shot(`shortcuts-${theme}`);
    await s.page.keyboard.press("Escape");
    for (const w of [1024, 768, 375]) {
      await s.page.setViewportSize({ width: w, height: w === 375 ? 812 : 900 });
      await s.go("/today", 1600);
      await s.shot(`today-${theme}-${w}`, true);
    }
    await s.finish();
  });

  test(`other routes · ${theme}`, async () => {
    const s = await session();
    await s.seed("8 subjects · 3 exams");
    await s.setTheme(theme);
    await s.go("/subjects", 1500);
    await s.shot(`subjects-${theme}`, true);
    await s.page.locator('main a[href^="/subjects/"]').first().click();
    await s.page.waitForURL(/\/subjects\/[^/]+$/);
    await s.settle(1200);
    await s.shot(`subject-space-${theme}`, true);
    await s.go("/schedule", 1500);
    await s.shot(`schedule-${theme}`, true);
    await s.go("/today", 1200);
    await s.page.keyboard.press("ControlOrMeta+k");
    await s.settle(700);
    await s.shot(`palette-${theme}`);
    await s.finish();
  });

  test(`study and empty states · ${theme}`, async () => {
    const s = await session();
    await s.seed("Fresh (as after onboarding)");
    await s.setTheme(theme);
    await s.go("/today", 1800);
    await s.shot(`today-fresh-${theme}`, true);
    await s.go("/subjects", 800);
    await s.page.locator('main a[href^="/subjects/"]').first().click();
    await s.page.waitForURL(/\/subjects\/[^/]+$/);
    await s.settle(600);
    await s.page.locator('input[type="file"]').first().setInputFiles(pdf("Unit 4 - Entropy", 12));
    await expect(s.page.getByRole("link", { name: "Open Unit 4 - Entropy" })).toBeVisible({ timeout: 40_000 });
    await s.page.getByRole("link", { name: "Open Unit 4 - Entropy" }).click();
    await s.page.waitForURL(/\/study\//);
    await expect(s.page.locator(".pdf-page canvas").first()).toBeVisible({ timeout: 20_000 });
    await s.settle(900);
    await s.shot(`study-${theme}`);
    await s.finish();
  });

  test(`onboarding · ${theme}`, async () => {
    const s = await session(1280, 800);
    const { page } = s;
    await s.go("/dev/pulse", 400);
    await s.setTheme(theme);
    await page.getByRole("button", { name: "Hold to wipe all data" }).focus();
    await page.keyboard.down(" ");
    await page.waitForTimeout(1300);
    await page.keyboard.up(" ");
    await expect(page.getByText("Wiped", { exact: true })).toBeVisible();
    await page.goto("/onboarding"); // a new device's "/" is the landing page (stage 3L)
    await page.waitForURL("**/onboarding");
    await s.settle(2000);
    await s.shot(`onboarding-arrival-${theme}`);
    await page.getByRole("button", { name: "Begin" }).click();
    await s.settle(800);
    await page.getByPlaceholder("Your name").pressSequentially("Asha", { delay: 60 });
    await page.getByRole("button", { name: "Continue" }).click();
    await s.settle(1000);
    await s.shot(`onboarding-field-${theme}`);
    await s.finish();
  });

  test(`onboarding hand-off into Today · ${theme}`, async () => {
    const s = await session(1280, 800);
    const { page } = s;
    await s.go("/dev/pulse", 400);
    await s.setTheme(theme);
    await page.getByRole("button", { name: "Hold to wipe all data" }).focus();
    await page.keyboard.down(" ");
    await page.waitForTimeout(1300);
    await page.keyboard.up(" ");
    await expect(page.getByText("Wiped", { exact: true })).toBeVisible();
    await page.goto("/onboarding"); // a new device's "/" is the landing page (stage 3L)
    await page.waitForURL("**/onboarding");
    await page.getByRole("button", { name: "Begin" }).click();
    await page.getByPlaceholder("Your name").pressSequentially("Asha", { delay: 30 });
    await page.getByRole("button", { name: "Continue" }).click();
    await page.getByRole("button", { name: /Engineering/ }).first().click();
    await page.getByRole("button", { name: "Keep it broad" }).click();
    await page.getByRole("button", { name: "Continue" }).click();
    await page.getByRole("button", { name: "Continue" }).click();
    await page.getByRole("button", { name: "Continue" }).click();
    await page.getByRole("radio", { name: /Later/ }).click();
    await page.getByRole("button", { name: "Finish setup" }).click();
    await s.settle(700);
    await s.shot(`handoff-midway-${theme}`);
    await page.waitForURL("**/today", { timeout: 20_000 });
    await s.settle(2200);
    await s.shot(`handoff-landed-${theme}`);
    await s.finish();
  });
}
