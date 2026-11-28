import { chromium, expect, test, type Browser, type Page } from "@playwright/test";
import { mkdirSync, mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { makeSamplePdf } from "../lib/dev/sample-pdf";

/**
 * Screenshots + short screen recordings of the whole app → docs/gallery.
 * Run against the production server:  npm run build && npm run start -- -p 3101  then  npm run shots
 *
 * Each stage gets its own browser and its own data and stays short: in this environment a
 * browser that lived longer than ~30 s was killed from outside, mid-run.
 */
const BASE = process.env.BASE_URL ?? "http://localhost:3101";
const OUT = "docs/gallery";
const W = 1440;
const H = 900;
const pdf = (title: string, pages: number) => ({ name: `${title}.pdf`, mimeType: "application/pdf", buffer: Buffer.from(makeSamplePdf({ title, pages, prose: true })) });

test.describe.configure({ mode: "serial" });
test.beforeAll(() => {
  mkdirSync(OUT, { recursive: true });
  for (const f of readdirSync(OUT)) if (/\.(png|webm)$/.test(f)) rmSync(join(OUT, f));
});

async function session(opts: { video?: boolean; width?: number; height?: number } = {}) {
  const browser: Browser = await chromium.launch({ channel: "chrome" });
  const tmp = mkdtempSync(join(tmpdir(), "cadence-shots-"));
  const width = opts.width ?? W;
  const height = opts.height ?? H;
  const ctx = await browser.newContext({
    baseURL: BASE,
    viewport: { width, height },
    deviceScaleFactor: 1.5,
    colorScheme: "dark",
    ...(opts.video ? { recordVideo: { dir: tmp, size: { width, height } } } : {}),
  });
  // The app now opens in light on a first visit; the gallery's default is dark ("light" is in the file name).
  await ctx.addInitScript(() => {
    if (!localStorage.getItem("cadence:prefs")) localStorage.setItem("cadence:prefs", JSON.stringify({ theme: "dark", reducedMotion: false, accent: "iris" }));
    // full-page shots don't scroll, so Today's scroll reveals would never fire: show it as on a second visit
    if (!(window as unknown as { __entrance?: boolean }).__entrance) sessionStorage.setItem("cadence:entrance-played", "1");
  });
  const page: Page = await ctx.newPage();
  const settle = (ms = 900) => page.waitForTimeout(ms);
  const shot = (name: string, fullPage = false) => page.screenshot({ path: `${OUT}/${name}.png`, fullPage });
  const go = async (path: string, ms = 1400) => {
    await page.goto(path);
    await settle(ms);
  };
  const setTheme = (theme: "dark" | "light") =>
    page.evaluate((t) => localStorage.setItem("cadence:prefs", JSON.stringify({ theme: t, reducedMotion: false, accent: "iris" })), theme);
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
  /** Subjects → first subject → upload PDFs → wait for the cards. */
  const uploadPdfs = async (files: Array<ReturnType<typeof pdf>>) => {
    await go("/subjects", 800);
    await page.locator('main a[href^="/subjects/"]').first().click();
    await page.waitForURL(/\/subjects\/[^/]+$/);
    await settle(600);
    await page.locator('input[type="file"]').first().setInputFiles(files);
    await expect(page.getByRole("link", { name: `Open ${files[files.length - 1].name.replace(/\.pdf$/, "")}` })).toBeVisible({ timeout: 40_000 });
    await settle(900);
  };
  const finish = async (videoName?: string) => {
    const v = page.video();
    await page.close();
    if (videoName) await v?.saveAs(`${OUT}/${videoName}.webm`);
    await ctx.close();
    await browser.close();
    rmSync(tmp, { recursive: true, force: true });
  };
  return { page, settle, shot, go, setTheme, seed, uploadPdfs, finish };
}

// ───────────────────────── 1. Onboarding → assembly (with a screen recording)
test("onboarding", async () => {
  const s = await session({ video: true, width: 1280, height: 800 });
  const { page } = s;
  await page.goto("/onboarding"); // a new device's "/" is the landing page (stage 3L)
  await page.waitForURL("**/onboarding");
  await s.settle(2000);
  await s.shot("01-onboarding-arrival");
  await page.getByRole("button", { name: "Begin" }).click();
  await s.settle(800);
  await page.getByPlaceholder("Your name").pressSequentially("Asha", { delay: 80 });
  await s.shot("02-onboarding-name");
  await page.getByRole("button", { name: "Continue" }).click();
  await s.settle(1000);
  await s.shot("03-onboarding-field");
  await page.getByRole("button", { name: /Engineering/ }).first().click();
  await s.settle(1000);
  await s.shot("04-onboarding-branch");
  await page.getByRole("button", { name: "Keep it broad" }).click();
  await page.getByRole("button", { name: "Continue" }).click();
  await s.settle(800);
  await s.shot("05-onboarding-year");
  await page.getByRole("button", { name: "Continue" }).click();
  await s.settle(1000);
  await s.shot("06-onboarding-subjects");
  await page.getByRole("button", { name: "Continue" }).click();
  await s.settle(1000);
  await s.shot("07-onboarding-timetable");
  await page.getByRole("radio", { name: /Later/ }).click();
  await page.getByRole("button", { name: "Finish setup" }).click();
  await s.settle(600);
  await s.shot("08-onboarding-assembly-midway");
  await page.waitForURL("**/today", { timeout: 20_000 });
  await s.settle(2200);
  await s.shot("09-today-after-onboarding");
  await s.finish("video-1-onboarding-to-today");
});

// ───────────────────────── 2. Today, busy (exam season): Pulse, light, phone
test("today", async () => {
  const s = await session();
  const { page } = s;
  await s.seed("8 subjects · 3 exams");
  await s.go("/today", 2200);
  await s.shot("10-today-exam-season", true);
  await page.mouse.move(W / 2, 28);
  await s.settle(900);
  await s.shot("11-today-pulse-glance");
  await page.mouse.move(W / 2, 600);
  await s.setTheme("light");
  await s.go("/today", 1600);
  await s.shot("12-today-light", true);
  await s.setTheme("dark");
  await page.setViewportSize({ width: 390, height: 844 });
  await s.go("/today", 1600);
  await s.shot("13-today-phone", true);
  await s.finish();
});

// ───────────────────────── 3. Subjects grid + subject space with PDFs
test("subjects", async () => {
  const s = await session();
  await s.seed("8 subjects · 3 exams");
  await s.go("/subjects", 1600);
  await s.shot("14-subjects-grid", true);
  await s.uploadPdfs([pdf("Lecture 1 - Basics", 12), pdf("Lecture 2 - Cycles", 14), pdf("Unit 4 - Entropy", 16)]);
  await s.shot("15-subject-space", true);
  await s.finish();
});

// ───────────────────────── 4. Study Mode, ⌘K over note text, quick add, backup
test("study and palette", async () => {
  const s = await session();
  const { page } = s;
  await s.seed("Fresh (as after onboarding)");
  await s.uploadPdfs([pdf("Unit 4 - Entropy", 30)]);
  await page.getByRole("link", { name: "Open Unit 4 - Entropy" }).click();
  await page.waitForURL(/\/study\//);
  await expect(page.locator(".pdf-page canvas").first()).toBeVisible({ timeout: 20_000 });
  await s.settle(700);
  await page.getByRole("textbox", { name: "Notes" }).click();
  await page.keyboard.type("Clausius inequality: dQ/T is at most zero around a cycle. ");
  await page.keyboard.type("@p ");
  await page.keyboard.press("Enter");
  await page.keyboard.type("/chec");
  await page.keyboard.press("Enter");
  await page.keyboard.type("Revise the Carnot cycle");
  await page.keyboard.press("Enter");
  await page.keyboard.press("Enter");
  const span = page.locator(".textLayer span", { hasText: "Clausius inequality states" }).first();
  const b = (await span.boundingBox())!;
  await page.mouse.move(b.x + 3, b.y + b.height / 2);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width - 6, b.y + b.height / 2, { steps: 6 });
  await page.mouse.up();
  await s.settle(400);
  await s.shot("16-study-selection-toolbar");
  await page.getByRole("button", { name: "Send to notes" }).click();
  await s.settle(700);
  await page.mouse.move(700, 8);
  await s.settle(500);
  await s.shot("17-study-split");
  await page.getByRole("button", { name: /start a focus block/ }).click();
  await s.settle(900);
  await s.shot("18-study-focus-timer-running");
  await page.keyboard.press("ControlOrMeta+\\");
  await s.settle(700);
  await s.shot("19-study-pdf-only");
  await page.keyboard.press("ControlOrMeta+\\");
  await s.settle(700);
  await s.shot("20-study-notes-only");
  await page.keyboard.press("ControlOrMeta+\\");
  await s.settle(500);
  await page.keyboard.press("ControlOrMeta+k");
  await s.settle(700);
  await s.shot("32-command-palette");
  await page.getByPlaceholder(/Search subjects/).fill("clausius");
  await s.settle(600);
  await s.shot("33-command-palette-search-notes");
  await page.getByPlaceholder(/Search subjects/).fill("add dead");
  await page.keyboard.press("Enter");
  await s.settle(700);
  await s.shot("34-quick-add-deadline");
  await page.keyboard.press("Escape");
  await s.finish();
});

// ───────────────────────── 5. Study (light) + backup dialog
test("study light and backup", async () => {
  const s = await session();
  const { page } = s;
  await s.seed("Fresh (as after onboarding)");
  await s.uploadPdfs([pdf("Unit 4 - Entropy", 20)]);
  await s.setTheme("light");
  await page.getByRole("link", { name: "Open Unit 4 - Entropy" }).click();
  await page.waitForURL(/\/study\//);
  await expect(page.locator(".pdf-page canvas").first()).toBeVisible({ timeout: 20_000 });
  await page.reload();
  await expect(page.locator(".pdf-page canvas").first()).toBeVisible({ timeout: 20_000 });
  await s.settle(900);
  await s.shot("21-study-light");
  await s.setTheme("dark");
  await s.go("/today", 1200);
  await page.keyboard.press("ControlOrMeta+k");
  await page.getByPlaceholder(/Search subjects/).fill("backup");
  await page.keyboard.press("Enter");
  await s.settle(1000);
  await s.shot("35-backup-dialog");
  await s.finish();
});

// ───────────────────────── 6. Schedule: paint, trace a photo, edit, exams, deadlines, semester
test("schedule", async () => {
  const s = await session();
  const { page } = s;
  await s.seed("Fresh (as after onboarding)");
  await s.go("/schedule", 1200);
  const sweep = async (day: number, hour: number) => {
    const col = (await page.locator(`[data-day="${day}"]`).boundingBox())!;
    await page.mouse.move(col.x + 40, col.y + 56 * hour);
    await page.mouse.down();
    await page.mouse.move(col.x + 40, col.y + 56 * (hour + 1), { steps: 3 });
    await page.mouse.up();
  };
  const plan: Array<[number, number, string]> = [[1, 1, "Thermodynamics"], [2, 3, "Data"], [1, 5, "Signals"], [2, 6, "Engineering"]];
  for (const [i, [day, hour, name]] of plan.entries()) {
    await sweep(day, hour);
    const panel = page.getByRole("dialog", { name: "Add class" });
    await expect(panel).toBeVisible();
    if (i === 0) {
      await s.settle(400);
      await s.shot("22-schedule-paint-panel");
    }
    await panel.getByRole("button", { name: "Wednesday" }).click();
    await panel.getByRole("button", { name: "Friday" }).click();
    await panel.getByRole("group", { name: "Subject" }).getByRole("button", { name: new RegExp(name) }).first().click();
    await s.settle(350);
  }
  await page.mouse.move(W / 2, 120);
  await s.settle(500);
  await s.shot("23-schedule-week", true);
  await page.locator('[data-day="2"] [role=button]').first().click();
  await s.settle(600);
  await s.shot("26-schedule-edit-panel");
  await page.keyboard.press("Escape");
  await page.getByRole("radio", { name: "Exams" }).click();
  await s.settle(700);
  await page.getByRole("button", { name: /^Add exam/ }).click();
  await s.settle(700);
  await s.shot("28-exam-dialog");
  await page.keyboard.press("Escape");
  await s.settle(300);
  await page.getByRole("radio", { name: "Deadlines" }).click();
  await s.settle(600);
  await s.shot("29-schedule-deadlines");
  await page.getByRole("radio", { name: "Semester" }).click();
  await s.settle(500);
  await page.getByRole("radio", { name: "Alternating A / B" }).click();
  await s.settle(600);
  await s.shot("30-schedule-semester", true);
  await s.finish();
});

test("schedule trace photo and light", async () => {
  const s = await session();
  const { page } = s;
  await s.seed("Fresh (as after onboarding)");
  await s.go("/schedule", 1200);
  await page.evaluate(async () => {
    const c = document.createElement("canvas");
    c.width = 1200;
    c.height = 1000;
    const g = c.getContext("2d")!;
    g.fillStyle = "#fffdf4"; g.fillRect(0, 0, c.width, c.height);
    g.fillStyle = "#222"; g.font = "bold 40px sans-serif"; g.fillText("B.Tech Sem 3 - Time Table", 60, 70);
    const left = 120, top = 140, cw = 170, rh = 140;
    g.strokeStyle = "#555"; g.lineWidth = 2; g.font = "28px sans-serif";
    ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].forEach((d, i) => g.fillText(d, left + i * cw + 50, top - 20));
    for (let i = 0; i <= 6; i++) { g.beginPath(); g.moveTo(left + i * cw, top); g.lineTo(left + i * cw, top + 6 * rh); g.stroke(); }
    for (let j = 0; j <= 6; j++) { g.beginPath(); g.moveTo(left, top + j * rh); g.lineTo(left + 6 * cw, top + j * rh); g.stroke(); }
    const cell = (d: number, h: number, t: string, col: string) => { g.fillStyle = col; g.fillRect(left + d * cw + 4, top + h * rh + 4, cw - 8, rh - 8); g.fillStyle = "#111"; g.font = "bold 30px sans-serif"; g.fillText(t, left + d * cw + 16, top + h * rh + 80); };
    cell(0, 0, "DSA", "#ffd9b3"); cell(1, 1, "Thermo", "#ffc9c9"); cell(2, 0, "DSA", "#ffd9b3"); cell(4, 2, "Maths", "#d9f2c4");
    const blob: Blob = await new Promise((r) => c.toBlob((b) => r(b!), "image/png"));
    const input = document.querySelector('input[type="file"][aria-label="Choose a timetable photo"]') as HTMLInputElement;
    const dt = new DataTransfer();
    dt.items.add(new File([blob], "timetable.png", { type: "image/png" }));
    input.files = dt.files;
    input.dispatchEvent(new Event("change", { bubbles: true }));
  });
  await s.settle(2000);
  await s.shot("24-schedule-trace-align", true);
  await page.getByRole("button", { name: "Done aligning" }).click();
  await s.settle(600);
  await s.shot("25-schedule-trace-painting", true);
  await page.getByRole("button", { name: "Remove photo" }).click();
  await s.settle(500);
  await s.shot("37-schedule-ghost-week", true);
  await s.setTheme("light");
  await s.go("/schedule", 1400);
  await s.shot("31-schedule-light", true);
  await s.finish();
});

// ───────────────────────── 7. Empty states
test("empty states", async () => {
  const s = await session();
  await s.seed("Fresh (as after onboarding)");
  await s.go("/today", 1800);
  await s.shot("36-today-fresh-empty", true);
  await s.go("/subjects", 1200);
  await s.shot("38-subjects-fresh", true);
  await s.setTheme("light");
  await s.go("/today", 1500);
  await s.shot("39-today-fresh-light", true);
  await s.finish();
});

// ───────────────────────── 8. Screen recording: Today → Subjects → subject → Study Mode → back, Pulse, ⌘K
test("recording: navigation chain", async () => {
  const s = await session({ video: true, width: 1280, height: 800 });
  const { page } = s;
  await s.seed("8 subjects · 3 exams");
  await s.uploadPdfs([pdf("Unit 4 - Entropy", 12)]);
  await page.getByRole("link", { name: "Subjects" }).first().click();
  await s.settle(300);
  await s.go("/today", 1500);
  await page.getByRole("link", { name: "Subjects" }).first().click();
  await s.settle(1400);
  await page.locator('main a[href^="/subjects/"]').first().click();
  await s.settle(1600);
  await page.getByRole("link", { name: "Open Unit 4 - Entropy" }).click();
  await page.waitForURL(/\/study\//);
  await s.settle(2000);
  await page.mouse.move(640, 8);
  await s.settle(500);
  await page.getByRole("button", { name: /^Back to/ }).click();
  await page.waitForURL(/\/subjects\/[^/]+$/);
  await s.settle(1500);
  await page.getByRole("link", { name: "Today" }).first().click();
  await s.settle(1300);
  await page.mouse.move(640, 28);
  await s.settle(1100);
  await page.mouse.move(640, 500);
  await s.settle(400);
  await page.keyboard.press("ControlOrMeta+k");
  await s.settle(800);
  await page.getByPlaceholder(/Search subjects/).pressSequentially("entropy", { delay: 100 });
  await s.settle(1000);
  await s.finish("video-2-navigation-chain-and-palette");
});
