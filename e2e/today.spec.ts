import { expect, test } from "@playwright/test";
import { fixClock, specHour } from "./helpers";

/** A believable exam-season Today (8 subjects, 3 exams, a timetable, deadlines, PDFs). */
async function seedBusyToday(page: import("@playwright/test").Page) {
  await fixClock(page, specHour);
  await page.goto("/dev/pulse");
  await page.getByRole("button", { name: "8 subjects · 3 exams" }).click();
  await expect(page.getByText("Seeded: 8 subjects · 3 exams")).toBeVisible();
  await page.goto("/today");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
}

test("a Register row opens its own subject, and unfolds in place", async ({ page }) => {
  await seedBusyToday(page);
  const row = page.locator("ul > li [data-subject]").filter({ has: page.getByRole("link", { name: /^Thermodynamics / }) });

  // expand with → from the row's link; units, next class and Resume appear; Esc folds it away
  await row.getByRole("link", { name: /^Thermodynamics / }).focus();
  await page.keyboard.press("ArrowRight");
  const details = page.getByRole("region", { name: "Thermodynamics details" });
  await expect(details).toContainText("Unit 5");
  await expect(details.getByRole("link", { name: /Resume/ })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(details).toHaveCount(0);

  // the row goes to that subject's page (not the Subjects list)
  await row.getByRole("link", { name: /^Thermodynamics / }).click();
  await expect(page).toHaveURL(/\/subjects\/[0-9a-f-]{8,}$/);
  await expect(page.getByRole("heading", { name: "Thermodynamics" })).toBeVisible();
});

test("skipping a class from the Ribbon greys it out everywhere, and Undo brings it back", async ({ page }) => {
  await seedBusyToday(page);
  const block = page.getByLabel("Today's classes").getByRole("button", { name: /^Signals & Systems/ });
  const arc = page.locator("svg path[role=button][aria-label^='Signals & Systems']");

  await block.click();
  await page.getByRole("button", { name: "Skipping today" }).click();
  await expect(block).toHaveAttribute("aria-label", /skipped/i);
  await expect(arc).toHaveAttribute("aria-label", /skipped/i); // the Day Dial agrees
  await expect(page.getByText("Skipped. Pulse won’t remind you.")).toBeVisible();

  await page.getByRole("button", { name: "Undo" }).click();
  await expect(block).not.toHaveAttribute("aria-label", /skipped/i);
  await expect(arc).not.toHaveAttribute("aria-label", /skipped/i);

  // the choice is stored: a skipped class is still skipped after a reload
  await page.keyboard.press("Escape");
  await block.click();
  await page.getByRole("button", { name: "Skipping today" }).click();
  await expect(block).toHaveAttribute("aria-label", /skipped/i); // the write has landed before we reload
  await page.reload();
  await expect(page.getByLabel("Today's classes").getByRole("button", { name: /^Signals & Systems/ })).toHaveAttribute("aria-label", /skipped/i);
});

test("D and W switch the timeline between Day and Week, but never while typing", async ({ page }) => {
  await seedBusyToday(page);
  await expect(page.getByLabel("Today's classes")).toBeVisible();
  await page.keyboard.press("w");
  await expect(page.getByLabel("This week's classes")).toBeVisible();
  await page.keyboard.press("d");
  await expect(page.getByLabel("Today's classes")).toBeVisible();

  // typing a "w" in the ⌘K search must not flip the view
  await page.keyboard.press("ControlOrMeta+k");
  await page.getByPlaceholder(/Search subjects/).fill("w");
  await expect(page.getByLabel("This week's classes")).toHaveCount(0);
});

test("the exam card steps between exams, and a unit tick jumps to that unit", async ({ page }) => {
  await seedBusyToday(page);
  const card = page.getByRole("region", { name: "Next exam" });
  await expect(card).toContainText("1 of 2");
  await card.getByRole("button", { name: "Next exam" }).click();
  await expect(card).toContainText("2 of 2");
  await page.keyboard.press("ArrowLeft");
  await expect(card).toContainText("1 of 2");
  await card.getByRole("list", { name: /Units for/ }).getByRole("link").nth(4).click();
  await expect(page).toHaveURL(/#unit-/);
});

test("the Ledger filters deadlines with live counts, completes with Undo, and edits from the row", async ({ page }) => {
  await seedBusyToday(page);
  const ledger = page.getByRole("complementary", { name: "Exams and deadlines" });
  const filter = ledger.getByRole("radiogroup", { name: "Filter deadlines" });
  const rows = ledger.getByRole("checkbox");

  const count = async (name: string) => Number((await filter.getByRole("radio", { name: new RegExp(`^${name} \\d+`) }).innerText()).match(/\d+/)![0]);
  const all = await count("All");
  const overdue = await count("Overdue");
  expect(all).toBeGreaterThan(overdue);
  await expect(rows).toHaveCount(all);

  // filtering narrows the list; the counts on the filters don't move
  await filter.getByRole("radio", { name: /^Overdue/ }).click();
  await expect(rows).toHaveCount(overdue);
  expect(await count("All")).toBe(all);
  await filter.getByRole("radio", { name: /^All/ }).click();
  await expect(rows).toHaveCount(all);

  // complete → the count drops, an inline Undo appears; the choice is stored
  const first = rows.first();
  const title = (await first.getAttribute("aria-label"))!.replace(/^Mark | done$/g, "");
  await first.click();
  await expect(ledger.getByText(`${title} marked done`)).toBeVisible();
  await expect.poll(() => count("All")).toBe(all - 1);
  await page.reload();
  await expect(page.getByRole("complementary", { name: "Exams and deadlines" }).getByRole("checkbox")).toHaveCount(all - 1);

  // …and Undo brings it back (also stored)
  const again = page.getByRole("complementary", { name: "Exams and deadlines" }).getByRole("checkbox").first();
  const t2 = (await again.getAttribute("aria-label"))!.replace(/^Mark | done$/g, "");
  await again.click();
  await page.getByRole("button", { name: "Undo" }).click();
  await expect.poll(async () => page.getByRole("complementary", { name: "Exams and deadlines" }).getByRole("checkbox").count()).toBe(all - 1);
  await page.reload();
  await expect(page.getByRole("complementary", { name: "Exams and deadlines" }).getByRole("checkbox").first()).toHaveAttribute("aria-label", `Mark ${t2} done`);

  // the row body opens its details; Edit opens the same dialog Schedule uses, filled in
  await page.getByRole("complementary", { name: "Exams and deadlines" }).getByRole("button", { name: new RegExp(`^${t2}`) }).click();
  await page.getByRole("button", { name: "Edit", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "Edit deadline" })).toBeVisible();
  await expect(page.getByRole("dialog").getByRole("textbox").first()).toHaveValue(t2);
});

test("the theme toggle switches and remembers the theme across a reload", async ({ page }) => {
  await seedBusyToday(page);
  const html = page.locator("html");
  const before = (await html.getAttribute("data-theme"))!;
  const other = before === "light" ? "dark" : "light";
  await page.getByRole("button", { name: `Switch to ${other} theme` }).click();
  await expect(html).toHaveAttribute("data-theme", other);
  await page.reload();
  await expect(html).toHaveAttribute("data-theme", other); // applied before first paint
  await expect(page.getByRole("button", { name: `Switch to ${before} theme` })).toBeVisible();
});

test("G then T / S / C go places, ? lists the keys, and none of it fires while typing", async ({ page }) => {
  await seedBusyToday(page);
  await page.keyboard.press("g");
  await page.keyboard.press("s");
  await expect(page).toHaveURL(/\/subjects$/);
  await page.keyboard.press("g");
  await page.keyboard.press("c");
  await expect(page).toHaveURL(/\/schedule$/);
  await page.keyboard.press("g");
  await page.keyboard.press("t");
  await expect(page).toHaveURL(/\/today$/);

  await page.keyboard.press("Shift+?");
  const sheet = page.getByRole("dialog", { name: "Keyboard shortcuts" });
  await expect(sheet).toContainText("Go to Schedule");
  await page.keyboard.press("Escape");
  await expect(sheet).toHaveCount(0);

  // typing "gs" into the ⌘K search must stay on Today
  await page.keyboard.press("ControlOrMeta+k");
  await page.getByPlaceholder(/Search subjects/).pressSequentially("gs");
  await expect(page).toHaveURL(/\/today$/);
});

test("the entrance plays once per session: not on a second visit", async ({ page }) => {
  await seedBusyToday(page); // the first live view of Today in this session
  await page.evaluate(() => sessionStorage.clear());
  await page.reload();
  await expect(page.locator("h1 .split-word").first()).toBeVisible(); // the greeting is revealed word by word
  await page.reload();
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.locator("h1 .split-word")).toHaveCount(0); // second visit: instant
});

test("the instrument shows the sun by day and the moon by night, and tells the time", async ({ page }) => {
  await seedBusyToday(page);
  const dial = page.getByRole("figure", { name: "Today as a 24-hour dial" });
  await expect(dial.locator("[data-body]")).toHaveAttribute("data-body", "sun");
  await expect(dial).toContainText(`It's ${String(specHour).padStart(2, "0")}:00`);
  const night = new Date();
  night.setHours(22, 0, 0, 0);
  await page.clock.setFixedTime(night);
  await page.reload();
  await expect(dial.locator("[data-body]")).toHaveAttribute("data-body", "moon");
  await expect(dial).toContainText("It's 22:00");
});

test.describe("reduced motion", () => {
  test.use({ reducedMotion: "reduce" });
  test("the entrance never plays", async ({ page }) => {
    await seedBusyToday(page);
    await page.evaluate(() => sessionStorage.clear());
    await page.reload();
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.locator("h1 .split-word")).toHaveCount(0);
  });
});

test.describe("responsive", () => {
  for (const [w, h] of [[375, 812], [768, 1024], [1024, 800], [1440, 900]] as const) {
    test(`no sideways page scroll on Today, Subjects, Schedule at ${w}px`, async ({ page }) => {
      await page.setViewportSize({ width: w, height: h });
      await seedBusyToday(page);
      for (const path of ["/today", "/subjects", "/schedule"]) {
        await page.goto(path);
        await page.waitForTimeout(600);
        const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
        expect(over, `${path} overflows by ${over}px`).toBeLessThanOrEqual(0);
      }
    });
  }

  test("on a phone the Ribbon scrolls sideways and opens with Now in view", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await seedBusyToday(page);
    const ribbon = page.getByLabel("Today's classes");
    const m = await ribbon.evaluate((el) => ({ sw: el.scrollWidth, cw: el.clientWidth, left: el.scrollLeft }));
    expect(m.sw).toBeGreaterThan(m.cw);
    const hasNow = await page.getByText(/^Now \d/).first().evaluate((el) => {
      const r = el.getBoundingClientRect();
      return r.left >= 0 && r.right <= window.innerWidth;
    });
    expect(hasNow).toBe(true);
  });

  test("on a phone the masthead is a Now strip under the greeting, with the full dial one tap away in a sheet", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await seedBusyToday(page);
    const strip = page.locator("[data-now-strip]");
    const h1 = (await page.getByRole("heading", { level: 1 }).boundingBox())!;
    const box = (await strip.boundingBox())!;
    expect(box.y).toBeGreaterThan(h1.y + h1.height);
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(375);
    // the dial is not squeezed onto the page: it opens in a sheet
    await expect(page.getByRole("figure", { name: "Today as a 24-hour dial" })).toHaveCount(0);
    await strip.getByRole("button", { name: "Full dial" }).click();
    const sheet = page.getByRole("dialog");
    const dial = sheet.getByRole("figure", { name: "Today as a 24-hour dial" });
    await expect(dial).toBeVisible();
    const d = (await dial.boundingBox())!;
    expect(d.x).toBeGreaterThanOrEqual(0);
    expect(d.x + d.width).toBeLessThanOrEqual(375);
    await page.keyboard.press("Escape");
    await expect(sheet).toHaveCount(0);
  });

  test("on a phone the header is one row, ≤ 64 px, and More (in the bottom bar) holds Study, search, theme and settings", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await seedBusyToday(page);
    const header = page.locator("header").first();
    expect((await header.boundingBox())!.height).toBeLessThanOrEqual(64);
    // the wordmark, Pulse and + sit on the same row
    const tops = await Promise.all(
      [page.getByRole("link", { name: "Cadence, Today" }), page.locator("[data-pulse]"), page.getByRole("button", { name: "Quick add" })].map(async (l) => {
        const b = (await l.boundingBox())!;
        return b.y + b.height / 2;
      }),
    );
    expect(Math.max(...tops) - Math.min(...tops)).toBeLessThan(4);

    // More is the last item of the bottom bar, there is no sidebar, and no Settings gear
    const dock = page.locator(".shell-dock");
    await expect(dock.getByRole("link")).toHaveCount(4);
    await expect(page.getByRole("button", { name: "Settings" })).toHaveCount(0);

    // keyboard: More opens with Enter; Study and search are its first items
    await page.getByRole("button", { name: "More" }).focus();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("menuitem", { name: /^Study/ })).toBeVisible();
    await expect(page.getByRole("menuitemradio", { name: /Auto/ })).toBeVisible();
    await expect(page.getByRole("menuitem", { name: "Keyboard shortcuts" })).toBeVisible();
    await page.getByRole("menuitem", { name: "Search or jump" }).click();
    await expect(page.getByPlaceholder(/Search subjects/)).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0); // its backdrop has faded out

    // the Pulse's panel opens inside the screen
    await page.locator("[data-pulse]").click();
    const panel = page.locator("[data-pulse] + div");
    const box = (await panel.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(375);
  });

  test("on a tablet the Ribbon fits without scrolling", async ({ page }) => {
    await page.setViewportSize({ width: 768, height: 1024 });
    await seedBusyToday(page);
    const m = await page.getByLabel("Today's classes").evaluate((el) => ({ sw: el.scrollWidth, cw: el.clientWidth }));
    expect(m.sw).toBeLessThanOrEqual(m.cw);
  });
});

test.describe("touch", () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });
  test("a Register row takes two taps: the first unfolds it, the second opens the subject", async ({ page }) => {
    await seedBusyToday(page);
    // (the Subject overview tile has a Thermodynamics link too: this is the Register row's)
    const link = page.locator("ul > li [data-subject]").getByRole("link", { name: /^Thermodynamics / });
    await link.tap();
    await expect(page.getByRole("region", { name: "Thermodynamics details" })).toBeVisible();
    await expect(page).toHaveURL(/\/today$/);
    await link.tap();
    await expect(page).toHaveURL(/\/subjects\/[0-9a-f-]{8,}$/);
  });
});
