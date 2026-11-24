import { expect, test, type Page } from "@playwright/test";
import { fixClock, specHour } from "./helpers";

async function seedToday(page: Page, opts: { reduced?: boolean } = {}) {
  await fixClock(page, specHour);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/dev/pulse");
  await page.getByRole("button", { name: "8 subjects · 3 exams" }).click();
  await expect(page.getByText("Seeded: 8 subjects · 3 exams")).toBeVisible();
  await page.evaluate((r) => localStorage.setItem("cadence:prefs", JSON.stringify({ theme: "light", reducedMotion: !!r, accent: "iris" })), opts.reduced);
  await page.goto("/today");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await page.waitForTimeout(1800); // entrance (once per session) is over
}

test("an idle Today runs no looping animations", async ({ page }) => {
  await seedToday(page);
  const looping = await page.evaluate(() =>
    document.getAnimations().filter((a) => a.effect?.getComputedTiming().iterations === Infinity).map((a) => `${(a.effect as KeyframeEffect).target?.tagName}.${a.id || (a as CSSAnimation).animationName || "anim"}`),
  );
  expect(looping).toEqual([]);
});

test("the entrance (dial sweep, rolling clock, reveals) shifts no layout", async ({ page }) => {
  await fixClock(page, specHour);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/dev/pulse");
  await page.getByRole("button", { name: "8 subjects · 3 exams" }).click();
  await expect(page.getByText("Seeded: 8 subjects · 3 exams")).toBeVisible();
  await page.evaluate(() => {
    localStorage.setItem("cadence:prefs", JSON.stringify({ theme: "light", reducedMotion: false, accent: "iris" }));
    sessionStorage.removeItem("cadence:entrance-played");
  });
  await page.addInitScript(() => {
    const w = window as unknown as { __cls: number };
    w.__cls = 0;
    new PerformanceObserver((l) =>
      l.getEntries().forEach((e) => {
        const s = e as PerformanceEntry & { value: number; hadRecentInput: boolean };
        if (!s.hadRecentInput) w.__cls += s.value;
      }),
    ).observe({ type: "layout-shift", buffered: true });
  });
  await page.goto("/today");
  await expect(page.locator("h1 .split-word").first()).toBeVisible(); // the entrance is playing
  await page.waitForTimeout(2000);
  await page.mouse.wheel(0, 1600); // the scroll reveals
  await page.waitForTimeout(800);
  const cls = await page.evaluate(() => (window as unknown as { __cls: number }).__cls);
  console.log(`PERF entrance CLS ${cls.toFixed(4)}`);
  expect(cls).toBeLessThanOrEqual(0.01);
});

test("sweeping the pointer across the Register keeps frames inside 16.7 ms", async ({ page }) => {
  await seedToday(page);
  await page.evaluate(() => {
    const w = window as unknown as { __frames: number[]; __long: number[] };
    w.__frames = [];
    w.__long = [];
    let last = performance.now();
    const tick = (t: number) => {
      w.__frames.push(t - last);
      last = t;
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
    new PerformanceObserver((l) => l.getEntries().forEach((e) => w.__long.push(e.duration))).observe({ entryTypes: ["longtask"] });
  });
  const rows = page.locator("ul > li [data-subject] a[href^='/subjects/']");
  const n = await rows.count();
  for (let pass = 0; pass < 3; pass++) {
    for (let i = 0; i < n; i++) {
      const b = await rows.nth(pass % 2 ? n - 1 - i : i).boundingBox();
      if (b) await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 12 });
    }
  }
  const { frames, long } = await page.evaluate(() => {
    const w = window as unknown as { __frames: number[]; __long: number[] };
    return { frames: w.__frames.slice(2), long: w.__long };
  });
  const sorted = [...frames].sort((a, b) => a - b);
  const q = (p: number) => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))];
  const over = frames.filter((f) => f > 16.7 * 1.5).length;
  console.log(`PERF register sweep: ${frames.length} frames, median ${q(0.5).toFixed(1)} ms, p95 ${q(0.95).toFixed(1)} ms, p99 ${q(0.99).toFixed(1)} ms, max ${sorted.at(-1)!.toFixed(1)} ms, slower than 25 ms: ${over}, long tasks (>50 ms): ${long.length}`);
  expect(frames.length).toBeGreaterThan(100);
  expect(q(0.95)).toBeLessThan(25); // 60 Hz = 16.7 ms, one missed vsync = 33; 25 leaves room for timer jitter on a busy machine
  expect(long.length).toBe(0);
});

test("Tab visits Today top to bottom, and every stop has a name", async ({ page }) => {
  await seedToday(page);
  const stops: { name: string; top: number; chrome: boolean }[] = [];
  for (let i = 0; i < 40; i++) {
    await page.keyboard.press("Tab");
    const s = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement | null;
      if (!el || el === document.body) return null;
      const name = el.getAttribute("aria-label") ?? el.textContent?.trim().slice(0, 40) ?? "";
      // the sidebar and the top bar come first in the tab order and have their own order
      return { name, top: Math.round(el.getBoundingClientRect().top + window.scrollY), tag: el.tagName, chrome: !!el.closest("aside, header") };
    });
    if (!s) continue;
    expect(s.name, `stop ${i} (${s.tag}) has no name`).not.toBe("");
    stops.push({ name: s.name, top: s.top, chrome: s.chrome });
  }
  console.log("TAB " + stops.map((s) => `${s.top}:${s.name.slice(0, 22)}`).join(" | "));
  // after the sidebar and the top bar, the reading order never jumps back up the page by more than a
  // row. The tiles sit side by side, so one tile's last link (a legend row near its foot) can come
  // before the next tile's first (an action at its head): up to a tile's height of jump is a row.
  const afterHeader = stops.filter((s) => !s.chrome && s.top > 120);
  for (let i = 1; i < afterHeader.length; i++) expect(afterHeader[i].top, `${afterHeader[i].name} comes after ${afterHeader[i - 1].name}`).toBeGreaterThanOrEqual(afterHeader[i - 1].top - 260);
});

test("closing a popover or dialog puts focus back where it came from", async ({ page }) => {
  await seedToday(page);
  const block = page.getByLabel("Today's classes").getByRole("button").first();
  await block.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(block).toBeFocused();

  const detailsBtn = page.getByRole("complementary", { name: "Exams and deadlines" }).locator('button[aria-haspopup="dialog"]').first();
  await detailsBtn.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(detailsBtn).toBeFocused();

  const search = page.getByRole("button", { name: /Search or jump/ });
  await search.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(search).toBeFocused();

  const settings = page.getByRole("button", { name: /^Settings/ });
  await settings.focus();
  await page.keyboard.press("Shift+?");
  await expect(page.getByRole("dialog", { name: /keyboard shortcuts/i })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(settings).toBeFocused();
});

test.describe("reduced motion walkthrough", () => {
  test.use({ reducedMotion: "reduce" });
  test("nothing slides, rolls or fades on Today", async ({ page }) => {
    await seedToday(page, { reduced: true });
    // no entrance, no words revealing, no running animations at rest
    await expect(page.locator("h1 .split-word")).toHaveCount(0);
    expect(await page.evaluate(() => document.getAnimations().filter((a) => a.playState === "running").length)).toBe(0);
    // expanding a Register row is immediate: its full height is there on the next frame
    await page.getByRole("button", { name: /^Expand / }).first().click();
    const panel = page.getByRole("region", { name: /details$/ }).first();
    await expect(panel).toBeVisible();
    const [early, settled] = await panel.evaluate(async (el) => {
      const a = el.getBoundingClientRect().height;
      await new Promise((r) => setTimeout(r, 600));
      return [a, el.getBoundingClientRect().height];
    });
    expect(early).toBeGreaterThanOrEqual(settled - 1);
    // the theme toggle swaps at once: no view transition is started
    await page.evaluate(() => {
      const w = window as unknown as { __vt: number };
      w.__vt = 0;
      const orig = document.startViewTransition?.bind(document);
      if (orig) document.startViewTransition = ((cb: never) => { w.__vt++; return orig(cb); }) as never;
    });
    await page.getByRole("button", { name: /dark theme/i }).click();
    await expect.poll(() => page.evaluate(() => document.documentElement.dataset.theme)).toBe("dark");
    expect(await page.evaluate(() => (window as unknown as { __vt: number }).__vt)).toBe(0);
    // Ribbon popovers open without an animation
    await page.getByLabel("Today's classes").getByRole("button").first().click();
    const anim = await page.evaluate(() => document.querySelector(".surface-pop") ? getComputedStyle(document.querySelector(".surface-pop")!).animationName : "none");
    expect(anim).toBe("none");
  });
});
