import { chromium, expect, test, type Browser, type Page } from "@playwright/test";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { applyHomography, rectQuad, solveHomography, type Quad } from "../lib/schedule/homography";
import { samplePhoto } from "../e2e/sample-timetable";

/**
 * The reference pack (docs/reference): a clean matrix of screenshots (every screen x light/dark x
 * desktop/phone), close-ups of the parts that move, the Auto palettes through the day, and short
 * screen recordings of every interaction. Not a test suite: it writes files.
 *
 *   npm run build && npm run start -- -p 3101
 *   npx playwright test -c playwright.shots.config.ts e2e-shots/reference.spec.ts
 *   (--grep "matrix" / "closeup" / "video" runs one part)
 *
 * Every session is short (a browser that lives long enough gets killed here) and every step is
 * wrapped, so one missed selector costs one picture, not the pack.
 */
const BASE = process.env.BASE_URL ?? "http://localhost:3101";
const OUT = "docs/reference/media";
const SHOTS = `${OUT}/shots`;
const VIDS = `${OUT}/video-raw`;
mkdirSync(SHOTS, { recursive: true });
mkdirSync(VIDS, { recursive: true });

type Opts = { hour?: number; width?: number; height?: number; theme?: "light" | "dark" | "auto" | null; video?: boolean; phone?: boolean; entrance?: boolean };

async function session(o: Opts = {}) {
  const phone = !!o.phone;
  const width = o.width ?? (phone ? 390 : 1440);
  const height = o.height ?? (phone ? 844 : 900);
  const browser: Browser = await chromium.launch({ channel: "chrome" });
  const tmp = mkdtempSync(join(tmpdir(), "cadence-ref-"));
  const ctx = await browser.newContext({
    baseURL: BASE,
    viewport: { width, height },
    deviceScaleFactor: phone ? 2 : 1.5,
    isMobile: phone,
    hasTouch: phone,
    colorScheme: "light",
    ...(o.video ? { recordVideo: { dir: tmp, size: { width, height } } } : {}),
  });
  const theme = o.theme === undefined ? "light" : o.theme;
  await ctx.addInitScript(
    ([t, entrance]) => {
      if (t && !localStorage.getItem("cadence:prefs")) {
        const prefs = t === "auto" ? { mode: "auto", reducedMotion: false, accent: "iris" } : { theme: t, reducedMotion: false, accent: "iris" };
        localStorage.setItem("cadence:prefs", JSON.stringify(prefs));
      }
      if (!entrance) sessionStorage.setItem("cadence:entrance-played", "1");
    },
    [theme, !!o.entrance] as const,
  );
  const page: Page = await ctx.newPage();
  const d = new Date();
  d.setHours(o.hour ?? 12, 0, 0, 0);
  await page.clock.setFixedTime(d);
  const created = Date.now();
  let trim = 0;
  const settle = (ms = 900) => page.waitForTimeout(ms);
  /** Everything before this call (seeding, setup) is cut from the start of the recording. */
  const mark = () => {
    trim = (Date.now() - created) / 1000;
  };
  const shot = (name: string, fullPage = false) => page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage });
  const step = async (label: string, fn: () => Promise<unknown>) => {
    try {
      await fn();
    } catch (e) {
      console.log(`STEP FAILED [${label}]: ${String((e as Error).message).split("\n")[0]}`);
    }
  };
  const seedBusy = async (go = "/today") => {
    await page.goto(`/dev/pulse?demo=busy&history=28&go=${go}`);
    await page.waitForURL(`**${go}`, { timeout: 30_000 });
  };
  const seedButton = async (label: string) => {
    await page.goto("/dev/pulse");
    await page.getByRole("button", { name: label }).click();
    await expect(page.getByText(`Seeded: ${label}`)).toBeVisible();
  };
  const finish = async (videoName?: string) => {
    const v = page.video();
    await page.close();
    if (videoName && v) {
      await v.saveAs(`${VIDS}/${videoName}.webm`);
      const f = `${VIDS}/trim.json`;
      const all = existsSync(f) ? JSON.parse(readFileSync(f, "utf8")) : {};
      all[videoName] = Math.max(0, +(trim - 0.2).toFixed(2));
      writeFileSync(f, JSON.stringify(all, null, 2));
    }
    await ctx.close();
    await browser.close();
    rmSync(tmp, { recursive: true, force: true });
  };
  return { page, settle, mark, shot, step, seedBusy, seedButton, finish, width, height };
}

const ribbon = (page: Page) => page.getByLabel("Today's classes");
const pdfBar = async (page: Page, name: RegExp | string) => {
  await page.mouse.move(400, 10); // the bar hides while reading
  await page.getByRole("button", { name }).click();
};
/** Wheel the page smoothly top to bottom over `ms`. */
async function glide(page: Page, ms: number, frac = 1) {
  const total = await page.evaluate((f) => (document.documentElement.scrollHeight - innerHeight) * f, frac);
  const steps = Math.max(1, Math.round(ms / 60));
  await page.mouse.move(700, 450);
  for (let i = 0; i < steps; i++) {
    await page.mouse.wheel(0, total / steps);
    await page.waitForTimeout(60);
  }
}

// ═══════════════════════════ SCREENSHOTS ═══════════════════════════

for (const theme of ["light", "dark"] as const) {
  for (const device of ["desktop", "phone"] as const) {
    const phone = device === "phone";
    const tag = `${theme}-${device}`;

    test(`matrix A ${tag}: today, subjects, a subject, its notes`, async () => {
      const s = await session({ theme, phone });
      const { page } = s;
      await s.seedBusy();
      await s.settle(1800);
      await s.step("today", () => s.shot(`screen-today-${tag}`, true));
      await s.step("subjects", async () => {
        await page.goto("/subjects");
        // wait for the cards themselves: a bare timeout once caught the page with only its heading
        await page.locator('main a[href^="/subjects/"]').first().waitFor();
        await s.settle(1600);
        await s.shot(`screen-subjects-${tag}`, true);
      });
      await s.step("subject", async () => {
        await page.locator('main a[href^="/subjects/"]').first().click();
        await page.waitForURL(/\/subjects\/[^/]+$/);
        await s.settle(1600);
        await s.shot(`screen-subject-${tag}`, true);
      });
      await s.step("subject notes", async () => {
        await page.getByRole("link", { name: "Subject notes" }).click();
        await expect(page.getByRole("textbox", { name: /^Notes for / })).toBeVisible();
        await page.getByRole("textbox", { name: /^Notes for / }).click();
        await page.keyboard.type("Second law: entropy of an isolated system never decreases.");
        // the PDF list beside the page loads after the editor does: wait for it, or the frame shows an empty panel
        await expect(page.getByText("Unit 1.pdf").first()).toBeVisible();
        await s.settle(900);
        await s.shot(`screen-subject-notes-${tag}`, true);
      });
      await s.finish();
    });

    test(`matrix B ${tag}: schedule tabs and Study`, async () => {
      const s = await session({ theme, phone });
      const { page } = s;
      await s.seedBusy("/schedule");
      await s.settle(1600);
      await s.step("schedule week", () => s.shot(`screen-schedule-week-${tag}`, true));
      for (const [radio, file] of [
        ["Exams", "exams"],
        ["Deadlines", "deadlines"],
        ["Semester", "semester"],
      ] as const) {
        await s.step(`schedule ${file}`, async () => {
          await page.getByRole("radio", { name: radio }).click();
          await s.settle(900);
          await s.shot(`screen-schedule-${file}-${tag}`, true);
        });
      }
      await s.step("schedule month", async () => {
        await page.getByRole("radio", { name: "Calendar", exact: true }).click();
        await page.getByRole("radio", { name: "Month", exact: true }).click();
        await page.locator("[data-month]").waitFor();
        await s.settle(900);
        await s.shot(`screen-schedule-month-${tag}`, true);
      });
      await s.step("study", async () => {
        await page.goto("/dev/pulse?demo=study");
        await page.waitForURL(/\/study\//, { timeout: 30_000 });
        await expect(page.locator(".pdf-page canvas").first()).toBeVisible({ timeout: 25_000 });
        await s.settle(1500);
        await s.shot(`screen-study-${tag}`);
      });
      await s.finish();
    });
  }
}

// V3: the routes the redesign added (Analytics, Pulse, Focus, the read-only day)
for (const theme of ["light", "dark"] as const) {
  for (const device of ["desktop", "phone"] as const) {
    const phone = device === "phone";
    const tag = `${theme}-${device}`;
    test(`matrix F ${tag}: analytics, pulse, focus, another day, the bell`, async () => {
      const s = await session({ theme, phone });
      const { page } = s;
      await s.seedBusy("/progress");
      await page.locator("[data-chart='deadline-load']").waitFor({ timeout: 20_000 });
      await s.settle(2600);
      await s.step("analytics", () => s.shot(`screen-analytics-${tag}`, true));
      await s.step("pulse", async () => {
        await page.goto("/pulse");
        await page.locator("[data-pulse-page]").waitFor();
        await s.settle(1200);
        await s.shot(`screen-pulse-${tag}`, true);
      });
      await s.step("focus", async () => {
        await page.goto("/focus");
        await s.settle(1400);
        await s.shot(`screen-focus-${tag}`);
      });
      await s.step("another day", async () => {
        const t = new Date();
        t.setDate(t.getDate() + 1);
        await page.goto(`/today?date=${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, "0")}-${String(t.getDate()).padStart(2, "0")}`);
        await page.locator("[data-day-banner]").waitFor();
        await s.settle(1600);
        await s.shot(`screen-today-another-day-${tag}`, true);
      });
      await s.step("the bell", async () => {
        await page.goto("/today");
        await page.getByRole("button", { name: /^Inbox/ }).click();
        await page.getByLabel("Pulse inbox").waitFor();
        await s.settle(700);
        await s.shot(`screen-inbox-popover-${tag}`);
      });
      await s.finish();
    });
  }
}

test("matrix C: the landing page, scrolled through its sections (day and night, desktop and phone)", async () => {
  for (const [hour, phone] of [
    [12, false],
    [22, false],
    [12, true],
  ] as const) {
    const s = await session({ hour, phone, theme: null });
    const tag = `${hour === 12 ? "day" : "night"}-${phone ? "phone" : "desktop"}`;
    await s.page.goto("/welcome");
    await s.settle(2600);
    const stops = 8;
    for (let i = 0; i < stops; i++) {
      await s.step(`welcome ${i}`, async () => {
        await s.page.evaluate(([n, of]) => window.scrollTo(0, (n / (of - 1)) * (document.documentElement.scrollHeight - innerHeight)), [i, stops] as const);
        await s.settle(1300);
        await s.shot(`landing-${tag}-${String(i + 1).padStart(2, "0")}`);
      });
    }
    await s.finish();
  }
});

test("matrix D: the Auto palette through the day (Today at seven times)", async () => {
  for (const hour of [3, 6, 8, 12, 17, 19, 22]) {
    const s = await session({ hour, theme: "auto" });
    await s.seedBusy();
    await s.settle(1800);
    await s.step(`palette ${hour}`, () => s.shot(`palette-today-${String(hour).padStart(2, "0")}h`));
    await s.finish();
  }
});

test("matrix E: design tokens page, light and dark", async () => {
  for (const theme of ["light", "dark"] as const) {
    const s = await session({ theme });
    await s.page.goto("/dev/tokens");
    await s.settle(1500);
    await s.step(`tokens ${theme}`, () => s.shot(`tokens-${theme}`, true));
    await s.finish();
  }
});

test("closeup A: Today's parts", async () => {
  const s = await session({ theme: "light" });
  const { page } = s;
  await s.seedBusy();
  await s.settle(2000);
  await s.step("above the fold", () => s.shot("closeup-today-above-fold"));
  await s.step("instrument", () => page.getByLabel("Today as a 24-hour dial").screenshot({ path: `${SHOTS}/closeup-instrument.png` }));
  await s.step("ribbon", () => ribbon(page).screenshot({ path: `${SHOTS}/closeup-ribbon.png` }));
  await s.step("linked highlighting", async () => {
    await page.getByRole("button", { name: /^Expand / }).nth(1).hover();
    await s.settle(500);
    await s.shot("closeup-linked-highlighting");
  });
  await s.step("register row open", async () => {
    await page.getByRole("button", { name: /^Expand / }).nth(1).click();
    await s.settle(900);
    await s.shot("closeup-register-row-open");
    await page.keyboard.press("Escape");
  });
  await s.step("ribbon popover", async () => {
    await page.mouse.move(700, 300);
    await ribbon(page).getByRole("button").first().click();
    await s.settle(600);
    await s.shot("closeup-ribbon-popover");
  });
  await s.step("move form", async () => {
    await page.getByRole("button", { name: "Move today’s class…" }).click();
    await s.settle(700);
    await s.shot("closeup-move-class-form");
    await page.keyboard.press("Escape");
  });
  await s.step("week view", async () => {
    await page.getByRole("radio", { name: "Week", exact: true }).click();
    await s.settle(1000);
    await s.shot("closeup-ribbon-week");
  });
  await s.finish();
});

test("closeup B: the shell", async () => {
  const s = await session({ theme: "light" });
  const { page } = s;
  await s.seedBusy();
  await s.settle(1800);
  await s.step("pulse glance", async () => {
    await page.mouse.move(720, 28);
    await s.settle(1000);
    await s.shot("closeup-pulse-glance");
    await page.mouse.move(720, 600);
  });
  await s.step("palette", async () => {
    await page.keyboard.press("ControlOrMeta+k");
    await s.settle(700);
    await s.shot("closeup-palette-open");
    await page.getByPlaceholder(/Search subjects/).fill("entropy");
    await s.settle(900);
    await s.shot("closeup-palette-search");
    await page.keyboard.press("Escape");
    await s.settle(400);
  });
  await s.step("shortcuts", async () => {
    await page.keyboard.press("?");
    await s.settle(700);
    await s.shot("closeup-shortcuts-sheet");
    await page.keyboard.press("Escape");
    await s.settle(400);
  });
  await s.step("quick add", async () => {
    await page.getByRole("button", { name: "Quick add" }).click();
    await s.settle(700);
    await s.shot("closeup-quick-add-menu");
    await page.keyboard.press("Escape");
  });
  await s.step("theme reveal", async () => {
    await page.getByRole("button", { name: /^Switch to/ }).click();
    await s.settle(230);
    await s.shot("closeup-theme-reveal-midway");
    await s.settle(1000);
    await s.shot("closeup-theme-after");
  });
  await s.finish();
});

// ═══════════════════════════ VIDEOS ═══════════════════════════

test("video 01: landing page, scrolled start to finish", async () => {
  const s = await session({ video: true, theme: null });
  const { page } = s;
  await page.goto("/welcome");
  await s.settle(3200);
  await s.step("scroll", () => glide(page, 24_000));
  await s.settle(800);
  await s.finish("v01-landing-scroll");
});

test("video 02: landing to onboarding (the dial becomes the wordmark)", async () => {
  const s = await session({ video: true, theme: null });
  const { page } = s;
  await page.goto("/welcome");
  await s.settle(2800);
  await s.step("lean and click", async () => {
    const cta = page.getByText("Start your semester").first();
    const b = (await cta.boundingBox())!;
    await page.mouse.move(b.x - 160, b.y + b.height + 100);
    await page.mouse.move(b.x + b.width / 2 + 30, b.y + b.height / 2 + 12, { steps: 24 });
    await s.settle(900);
    await cta.click();
    await page.waitForURL("**/onboarding");
    await s.settle(2400);
    await page.getByRole("button", { name: "Begin" }).click();
    await s.settle(1000);
    await page.getByPlaceholder("Your name").pressSequentially("Asha", { delay: 90 });
    await s.settle(600);
    await page.getByRole("button", { name: "Continue" }).click();
    await s.settle(1600);
    await page.getByRole("button", { name: /Engineering/ }).first().click();
    await s.settle(2000);
  });
  await s.finish("v02-landing-to-onboarding");
});

test("video 03: Today's entrance and its scroll reveals", async () => {
  const s = await session({ video: true, theme: "light", entrance: true });
  const { page } = s;
  await page.goto("/dev/pulse?demo=busy&go=/today");
  await page.waitForURL("**/today", { timeout: 30_000 });
  s.mark();
  await s.settle(3800);
  await s.step("scroll", () => glide(page, 9000));
  await s.settle(1200);
  await s.step("back up", async () => {
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: "smooth" }));
    await s.settle(1800);
  });
  await s.finish("v03-today-entrance");
});

test("video 04: Today's register, exam card and ribbon", async () => {
  const s = await session({ video: true, theme: "light" });
  const { page } = s;
  await s.seedBusy();
  await s.settle(1800);
  s.mark();
  await s.step("hover linking", async () => {
    for (const i of [0, 2, 4]) {
      await page.getByRole("button", { name: /^Expand / }).nth(i).hover();
      await s.settle(1100);
    }
  });
  await s.step("row unfolds", async () => {
    await page.getByRole("button", { name: /^Expand / }).nth(1).click();
    await s.settle(1800);
    await page.getByRole("button", { name: /^Collapse / }).first().click();
    await s.settle(900);
  });
  await s.step("exam steps", async () => {
    await page.mouse.move(700, 80);
    await page.getByRole("button", { name: "Next exam" }).click();
    await s.settle(1300);
    await page.getByRole("button", { name: "Next exam" }).click();
    await s.settle(1300);
    await page.keyboard.press("ArrowLeft");
    await s.settle(1200);
  });
  await s.step("day to week", async () => {
    await page.getByRole("radio", { name: "Week", exact: true }).click();
    await s.settle(1600);
    await page.getByRole("radio", { name: "Day", exact: true }).click();
    await s.settle(1200);
  });
  await s.finish("v04-today-register-exam-ribbon");
});

test("video 05: moving one class for one day, and the theme reveal", async () => {
  const s = await session({ video: true, theme: "light" });
  const { page } = s;
  await s.seedBusy();
  await s.settle(1800);
  s.mark();
  await s.step("move a class", async () => {
    await ribbon(page).getByRole("button").first().click();
    await s.settle(1200);
    await page.getByRole("button", { name: "Move today’s class…" }).click();
    await s.settle(1200);
    const form = page.getByRole("form", { name: /^Move / });
    await form.getByLabel("Starts").fill("15:30");
    await form.getByLabel("Ends").fill("16:30");
    await s.settle(900);
    await form.getByRole("button", { name: "Move class" }).click();
    await s.settle(2400);
  });
  await s.step("undo", async () => {
    await ribbon(page).getByRole("button", { name: /moved/ }).first().click();
    await s.settle(900);
    await page.getByRole("button", { name: /^Undo/ }).first().click();
    await s.settle(2000);
  });
  await s.step("theme reveal", async () => {
    await page.mouse.move(700, 300);
    await page.getByRole("button", { name: /^Switch to/ }).click();
    await s.settle(2200);
    await page.getByRole("button", { name: /^Switch to/ }).click();
    await s.settle(2000);
  });
  await s.finish("v05-today-move-class-theme");
});

test("video 06: Pulse, the command palette and the keyboard chords", async () => {
  const s = await session({ video: true, theme: "light" });
  const { page } = s;
  await s.seedBusy();
  await s.settle(1800);
  s.mark();
  await s.step("pulse", async () => {
    await page.mouse.move(720, 28);
    await s.settle(1800);
    await page.mouse.move(720, 500);
    await s.settle(700);
  });
  await s.step("palette", async () => {
    await page.keyboard.press("ControlOrMeta+k");
    await s.settle(900);
    await page.getByPlaceholder(/Search subjects/).pressSequentially("entropy", { delay: 110 });
    await s.settle(1400);
    await page.keyboard.press("ArrowDown");
    await s.settle(500);
    await page.keyboard.press("ArrowDown");
    await s.settle(700);
    await page.keyboard.press("Escape");
    await s.settle(700);
  });
  await s.step("shortcuts sheet", async () => {
    await page.keyboard.press("?");
    await s.settle(1800);
    await page.keyboard.press("Escape");
    await s.settle(600);
  });
  await s.step("chords", async () => {
    await page.keyboard.press("g");
    await page.keyboard.press("s");
    await s.settle(1800);
    await page.keyboard.press("g");
    await page.keyboard.press("c");
    await s.settle(1800);
    await page.keyboard.press("g");
    await page.keyboard.press("t");
    await s.settle(1500);
  });
  await s.finish("v06-pulse-palette-chords");
});

test("video 07: Study Mode, the notes drawer and the layouts", async () => {
  const s = await session({ video: true, theme: "light" });
  const { page } = s;
  await page.goto("/dev/pulse?demo=study");
  await page.waitForURL(/\/study\//, { timeout: 30_000 });
  await expect(page.locator(".pdf-page canvas").first()).toBeVisible({ timeout: 25_000 });
  s.mark();
  await s.settle(1600);
  await s.step("pdf only", async () => {
    await pdfBar(page, "PDF only (⌘\\ cycles)");
    await s.settle(1200);
  });
  await s.step("drawer", async () => {
    await page.keyboard.press("ControlOrMeta+j");
    await expect(page.getByRole("textbox", { name: "Notes" })).toBeFocused();
    await s.settle(700);
    await page.keyboard.type("Carnot: efficiency depends only on the two reservoir temperatures.", { delay: 28 });
    await s.settle(1200);
    await page.keyboard.press("ControlOrMeta+j");
    await s.settle(1200);
  });
  await s.step("layouts", async () => {
    await pdfBar(page, /^Split/);
    await s.settle(1500);
    await pdfBar(page, /^Notes only/);
    await s.settle(1500);
    await pdfBar(page, /^Split/);
    await s.settle(1200);
  });
  await s.finish("v07-study-notes-drawer-layouts");
});

test("video 08: Study Mode, find, the thumbnail rail and the way back", async () => {
  const s = await session({ video: true, theme: "light" });
  const { page } = s;
  await page.goto("/dev/pulse?demo=study");
  await page.waitForURL(/\/study\//, { timeout: 30_000 });
  await expect(page.locator(".pdf-page canvas").first()).toBeVisible({ timeout: 25_000 });
  s.mark();
  await s.settle(1400);
  await s.step("pdf only", async () => {
    await pdfBar(page, "PDF only (⌘\\ cycles)");
    await s.settle(900);
  });
  await s.step("find", async () => {
    await page.keyboard.press("ControlOrMeta+f");
    await page.getByRole("searchbox", { name: "Find in PDF" }).pressSequentially("Carnot", { delay: 110 });
    await s.settle(2000);
    for (let i = 0; i < 3; i++) {
      await page.getByRole("searchbox", { name: "Find in PDF" }).press("Enter");
      await s.settle(1000);
    }
    await page.getByRole("searchbox", { name: "Find in PDF" }).press("Escape");
    await s.settle(900);
  });
  await s.step("rail", async () => {
    await page.keyboard.press("ControlOrMeta+Alt+t");
    await s.settle(2000);
    await page.mouse.move(900, 450);
    for (let i = 0; i < 12; i++) {
      await page.mouse.wheel(0, 260);
      await page.waitForTimeout(90);
    }
    await s.settle(1200);
    await page.keyboard.press("ControlOrMeta+Alt+t");
    await s.settle(1200);
  });
  await s.step("back", async () => {
    await page.mouse.move(640, 8);
    await s.settle(500);
    await page.getByRole("button", { name: /^Back to/ }).click();
    await s.settle(2000);
  });
  await s.finish("v08-study-find-rail-back");
});

test("video 09: Schedule, painting the week", async () => {
  const s = await session({ video: true, theme: "light" });
  const { page } = s;
  await s.seedButton("Fresh (as after onboarding)");
  await page.goto("/schedule");
  await s.settle(1200);
  s.mark();
  const sweep = async (day: number, hour: number) => {
    const col = (await page.locator(`[data-day="${day}"]`).boundingBox())!;
    await page.mouse.move(col.x + 40, col.y + 56 * hour);
    await page.mouse.down();
    await page.mouse.move(col.x + 40, col.y + 56 * (hour + 1.5), { steps: 8 });
    await page.mouse.up();
  };
  await s.step("paint", async () => {
    const plan: Array<[number, number, string]> = [
      [1, 1, "Thermodynamics"],
      [2, 3, "Data"],
      [1, 5, "Signals"],
    ];
    for (const [day, hour, name] of plan) {
      await sweep(day, hour);
      const panel = page.getByRole("dialog", { name: "Add class" });
      await expect(panel).toBeVisible();
      await s.settle(700);
      await panel.getByRole("button", { name: "Wednesday" }).click();
      await panel.getByRole("button", { name: "Friday" }).click();
      await s.settle(400);
      await panel.getByRole("group", { name: "Subject" }).getByRole("button", { name: new RegExp(name) }).first().click();
      await s.settle(900);
    }
  });
  await s.step("tabs", async () => {
    await page.mouse.move(700, 130);
    // V3: the first tab is Calendar (Week | Month); finish on its Month view, then back to Week
    for (const r of ["Exams", "Deadlines", "Semester", "Calendar", "Month", "Week"] as const) {
      await page.getByRole("radio", { name: r, exact: true }).click();
      await s.settle(1200);
    }
  });
  await s.finish("v09-schedule-paint-tabs");
});

const pad = (n: number) => String(n).padStart(2, "0");
const ymd = (d: Date) => `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}`;
function nextDow(dow: number): Date {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  while (d.getDay() !== dow) d.setDate(d.getDate() + 1);
  return d;
}
function makeIcs(): Buffer {
  const ev = (i: number, summary: string, day: number, start: string, end: string, extra: string[]) => [
    "BEGIN:VEVENT",
    `UID:ref-${i}`,
    `SUMMARY:${summary}`,
    `DTSTART:${ymd(nextDow(day))}T${start}00`,
    `DTEND:${ymd(nextDow(day))}T${end}00`,
    ...extra,
    "END:VEVENT",
  ];
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Cadence reference//EN",
    ...ev(0, "DSA Lecture", 1, "0900", "1000", ["RRULE:FREQ=WEEKLY;BYDAY=MO,WE", "LOCATION:LT-1"]),
    ...ev(1, "Thermo - Lab", 4, "1400", "1600", ["RRULE:FREQ=WEEKLY", "LOCATION:Heat Lab"]),
    ...ev(2, "Dentist", 2, "1700", "1730", []),
    "END:VCALENDAR",
  ];
  return Buffer.from(lines.join("\r\n") + "\r\n");
}

test("video 10: Schedule, importing a calendar file", async () => {
  const s = await session({ video: true, theme: "light" });
  const { page } = s;
  await s.seedButton("Fresh (as after onboarding)");
  await page.goto("/schedule");
  await expect(page.getByRole("heading", { name: "Schedule" })).toBeVisible();
  await s.settle(1000);
  s.mark();
  const ics = makeIcs();
  await s.step("open", async () => {
    await page.getByRole("button", { name: "Import calendar file (.ics)" }).click();
    await expect(page.getByRole("region", { name: "Import a calendar file" })).toBeVisible();
    await s.settle(1000);
  });
  await s.step("drag over", async () => {
    const zone = page.locator(".ics-drop");
    await zone.evaluate((el, body) => {
      const dt = new DataTransfer();
      dt.items.add(new File([body], "week.ics", { type: "text/calendar" }));
      (window as unknown as { __dt: DataTransfer }).__dt = dt;
      el.dispatchEvent(new DragEvent("dragenter", { bubbles: true, cancelable: true, dataTransfer: dt }));
      el.dispatchEvent(new DragEvent("dragover", { bubbles: true, cancelable: true, dataTransfer: dt }));
    }, ics.toString("utf8"));
    await s.settle(2200);
    await zone.evaluate((el) => el.dispatchEvent(new DragEvent("drop", { bubbles: true, cancelable: true, dataTransfer: (window as unknown as { __dt: DataTransfer }).__dt })));
    await expect(page.locator("[data-review-row]").first()).toBeVisible();
    await s.settle(1800);
  });
  await s.step("fix subjects", async () => {
    const dsa = page.getByLabel("Subject for DSA Lecture");
    await dsa.nth(0).selectOption({ label: "Data Structures" });
    await s.settle(600);
    await dsa.nth(1).selectOption({ label: "Data Structures" });
    await s.settle(900);
    const wed = page.getByRole("checkbox", { name: /Add DSA Lecture, Wednesday/ });
    await wed.uncheck();
    await s.settle(1200);
    await wed.check();
    await s.settle(900);
  });
  await s.step("confirm", async () => {
    await page.getByRole("button", { name: /^Add \d classes?$/ }).click();
    await s.settle(3200);
  });
  await s.finish("v10-schedule-import-calendar");
});

test("video 11: Schedule, aligning a timetable photo by four corners and reading it", async () => {
  test.setTimeout(180_000);
  const s = await session({ video: true, theme: "light" });
  const { page } = s;
  await s.seedBusy("/schedule");
  await s.settle(1200);
  s.mark();
  const photo = await samplePhoto(page);
  await s.step("choose photo", async () => {
    await page.getByLabel("Choose a timetable photo").setInputFiles({ name: "timetable.png", mimeType: "image/png", buffer: photo.buffer });
    await expect(page.getByRole("button", { name: "Done aligning" })).toBeVisible();
    await s.settle(2200);
  });
  await s.step("drag a corner", async () => {
    const dot = page.getByRole("button", { name: /corner of the photo/ }).first();
    const b = (await dot.boundingBox())!;
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
    await page.mouse.down();
    await page.mouse.move(b.x + b.width / 2 + 38, b.y + b.height / 2 + 30, { steps: 18 });
    await s.settle(500);
    await page.mouse.move(b.x + b.width / 2 - 12, b.y + b.height / 2 - 8, { steps: 14 });
    await page.mouse.up();
    await s.settle(1400);
  });
  await s.step("snap to the exact corners", async () => {
    const layer = (await page.locator("[data-trace-layer]").boundingBox())!;
    const toGrid = solveHomography(photo.body as Quad, rectQuad((layer.width / 6) * 5, layer.height))!;
    const corners = rectQuad(photo.width, photo.height).map((p) => {
      const g = applyHomography(toGrid, p);
      return { x: g.x / layer.width, y: g.y / layer.width };
    });
    await page.evaluate((c) => {
      const key = Object.keys(localStorage).find((k) => k.startsWith("cadence:trace:"))!;
      localStorage.setItem(key, JSON.stringify({ corners: c, opacity: 0.5 }));
    }, corners);
    await page.reload();
    await expect(page.locator("[data-trace-layer] img")).toBeVisible();
    await s.settle(1800);
  });
  await s.step("read", async () => {
    await page.locator("[data-trace-layer]").scrollIntoViewIfNeeded();
    await page.getByRole("button", { name: "Read the photo" }).click();
    await expect(page.locator("[data-review-row]").first()).toBeVisible({ timeout: 60_000 });
    await s.settle(6000);
  });
  await s.finish("v11-schedule-photo-align-read");
});

test("video 12: a phone, Today through the dock, Pulse and the palette", async () => {
  const s = await session({ video: true, phone: true, theme: "light" });
  const { page } = s;
  await s.seedBusy();
  await s.settle(1800);
  s.mark();
  await s.step("scroll today", async () => {
    await glide(page, 4500);
    await s.settle(700);
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: "smooth" }));
    await s.settle(1200);
  });
  await s.step("dock", async () => {
    await page.getByRole("link", { name: "Subjects" }).last().click();
    await s.settle(1800);
    await page.locator('main a[href^="/subjects/"]').first().click();
    await page.waitForURL(/\/subjects\/[^/]+$/);
    await s.settle(1800);
    await page.getByRole("link", { name: "Schedule" }).last().click();
    await s.settle(1800);
    await page.getByRole("link", { name: "Today" }).last().click();
    await s.settle(1500);
  });
  await s.finish("v12-phone-tour");
});
