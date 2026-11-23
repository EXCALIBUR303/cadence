import { chromium, expect, test, type Browser, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";

/**
 * V3 checkpoint 1: every screen on desktop (1440), tablet (834) and phone (390), light and dark,
 * plus the overlays that were restyled (palette, shortcuts, quick add, Pulse glance, backup,
 * add-class dialog). Writes docs/v3/cp1/after-*.png. Not a test suite.
 *
 *   npm run build && npm run start -- -p 3101
 *   npx playwright test -c playwright.shots.config.ts e2e-shots/checkpoint1.spec.ts
 */
const BASE = process.env.BASE_URL ?? "http://localhost:3101";
const OUT = "docs/v3/cp1";
mkdirSync(OUT, { recursive: true });

type Device = "desktop" | "tablet" | "phone";
const SIZE: Record<Device, { width: number; height: number; scale: number }> = {
  desktop: { width: 1440, height: 900, scale: 1 },
  tablet: { width: 834, height: 1112, scale: 1 },
  phone: { width: 390, height: 844, scale: 2 },
};

async function session(theme: "light" | "dark", device: Device) {
  const { width, height, scale } = SIZE[device];
  const phone = device === "phone";
  const browser: Browser = await chromium.launch({ channel: "chrome" });
  const ctx = await browser.newContext({
    baseURL: BASE,
    viewport: { width, height },
    deviceScaleFactor: scale,
    isMobile: phone,
    hasTouch: phone || device === "tablet",
    colorScheme: "light",
  });
  await ctx.addInitScript((t) => {
    if (!localStorage.getItem("cadence:prefs")) localStorage.setItem("cadence:prefs", JSON.stringify({ theme: t, reducedMotion: false, accent: "iris" }));
    sessionStorage.setItem("cadence:entrance-played", "1");
  }, theme);
  const page: Page = await ctx.newPage();
  const d = new Date();
  d.setHours(12, 0, 0, 0);
  await page.clock.setFixedTime(d);
  const tag = `${theme}-${device}`;
  const settle = (ms = 900) => page.waitForTimeout(ms);
  /** Staggered lists fade in over a second or two: wait until every item has arrived. */
  const arrived = () =>
    page
      .waitForFunction(() => [...document.querySelectorAll("main li > div, main ul > li")].every((e) => getComputedStyle(e).opacity === "1"), null, { timeout: 8000 })
      .catch(() => undefined);
  const shot = (name: string, fullPage = true) => page.screenshot({ path: `${OUT}/after-${name}-${tag}.png`, fullPage });
  const step = async (label: string, fn: () => Promise<unknown>) => {
    try {
      await fn();
    } catch (e) {
      console.log(`STEP FAILED [${label}]: ${String((e as Error).message).split("\n").slice(0, 14).join(" | ")}`);
    }
  };
  const seed = async (go: string) => {
    await page.goto(`/dev/pulse?demo=busy&go=${go}`);
    await page.waitForURL(`**${go}`, { timeout: 30_000 });
  };
  /** Whether the page scrolls sideways (it must never). */
  const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  return { page, tag, settle, arrived, shot, step, seed, overflow, close: () => browser.close() };
}

const MATRIX: [Device, "light" | "dark"][] = [
  ["desktop", "light"],
  ["desktop", "dark"],
  ["tablet", "light"],
  ["tablet", "dark"],
  ["phone", "light"],
  ["phone", "dark"],
];

for (const [device, theme] of MATRIX) {
  test(`cp1 screens ${theme}-${device}`, async () => {
    const s = await session(theme, device);
    const { page } = s;
    await s.seed("/today");
    await s.settle(1800);
    await s.step("today", () => s.shot("today"));
    await s.step("subjects", async () => {
      await page.goto("/subjects");
      await s.settle(1600);
      await s.arrived();
      await s.settle(600);
      await s.shot("subjects");
      expect(await s.overflow(), "subjects overflows sideways").toBeLessThanOrEqual(0);
    });
    await s.step("subject", async () => {
      await page.locator('main a[href^="/subjects/"]').first().click();
      await page.waitForURL(/\/subjects\/[^/]+$/);
      await s.settle(1600);
      await s.shot("subject");
      expect(await s.overflow(), "subject overflows sideways").toBeLessThanOrEqual(0);
    });
    await s.step("notes", async () => {
      await page.getByRole("link", { name: "Subject notes" }).click();
      await expect(page.getByRole("textbox", { name: /^Notes for / })).toBeVisible();
      await page.getByRole("textbox", { name: /^Notes for / }).click();
      await page.keyboard.type("Second law: entropy of an isolated system never decreases.");
      await s.settle(900);
      await s.shot("notes");
      expect(await s.overflow(), "notes overflows sideways").toBeLessThanOrEqual(0);
    });
    await s.close();
  });

  test(`cp1 schedule and study ${theme}-${device}`, async () => {
    const s = await session(theme, device);
    const { page } = s;
    await s.seed("/schedule");
    await s.settle(1600);
    await s.step("schedule week", () => s.shot("schedule-week"));
    for (const [radio, file] of [
      ["Exams", "exams"],
      ["Deadlines", "deadlines"],
      ["Semester", "semester"],
    ] as const) {
      await s.step(`schedule ${file}`, async () => {
        await page.getByRole("radio", { name: radio, exact: true }).click();
        await s.settle(900);
        await s.shot(`schedule-${file}`);
        expect(await s.overflow(), `schedule ${file} overflows sideways`).toBeLessThanOrEqual(0);
      });
    }
    await s.step("study", async () => {
      await page.goto("/dev/pulse?demo=study");
      await page.waitForURL(/\/study\//, { timeout: 30_000 });
      await expect(page.locator(".pdf-page canvas").first()).toBeVisible({ timeout: 25_000 });
      await s.settle(1500);
      await s.shot("study", false);
    });
    await s.close();
  });
}

for (const [device, theme] of [["desktop", "light"], ["desktop", "dark"], ["phone", "light"]] as [Device, "light" | "dark"][]) {
  test(`cp1 overlays ${theme}-${device}`, async () => {
    const s = await session(theme, device);
    const { page } = s;
    await s.seed("/today");
    await s.settle(1800);
    await s.step("palette", async () => {
      await page.keyboard.press("ControlOrMeta+k");
      await s.settle(700);
      await s.shot("palette", false);
      await page.keyboard.press("Escape");
      await s.settle(400);
    });
    await s.step("shortcuts", async () => {
      await page.keyboard.press("?");
      await s.settle(700);
      await s.shot("shortcuts", false);
      await page.keyboard.press("Escape");
      await s.settle(400);
    });
    await s.step("quick add", async () => {
      await page.getByRole("button", { name: "Quick add" }).click();
      await s.settle(700);
      await s.shot("quick-add", false);
      await page.keyboard.press("Escape");
      await s.settle(400);
    });
    await s.step("backup dialog", async () => {
      await page.getByRole("button", { name: /Stored on this device only/ }).click();
      await s.settle(900);
      await s.shot("backup", false);
      await page.keyboard.press("Escape");
      await s.settle(400);
    });
    await s.step("add class", async () => {
      await page.goto("/schedule");
      await s.settle(1200);
      await page.getByRole("button", { name: /Add class/ }).first().click();
      await s.settle(900);
      await s.shot("add-class", false);
    });
    await s.close();
  });
}
