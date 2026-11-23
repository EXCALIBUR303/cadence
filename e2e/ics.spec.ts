import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { seedFreshSemester } from "./helpers";

/**
 * Stage 10: importing a calendar file (PLAN_V2 §3.7). The file is made here, around today (the
 * fresh seed's semester runs from 30 days ago to 100 days ahead), and handed to the file input.
 */
const axeSource = readFileSync(require.resolve("axe-core/axe.min.js"), "utf8");

const pad = (n: number) => String(n).padStart(2, "0");
const ymd = (d: Date) => `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}`;
/** The next date on weekday `dow` (0 = Sunday), at least a day ahead. */
function next(dow: number): Date {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  while (d.getDay() !== dow) d.setDate(d.getDate() + 1);
  return d;
}

type Ev = { summary: string; day?: number; start: string; end: string; byDay?: string; location?: string; once?: boolean; allDay?: boolean };
function ics(events: Ev[]): Buffer {
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Cadence e2e//EN"];
  events.forEach((e, i) => {
    const date = ymd(next(e.day ?? 1));
    lines.push("BEGIN:VEVENT", `UID:e2e-${i}`, `SUMMARY:${e.summary}`);
    if (e.allDay) lines.push(`DTSTART;VALUE=DATE:${date}`);
    else lines.push(`DTSTART:${date}T${e.start.replace(":", "")}00`, `DTEND:${date}T${e.end.replace(":", "")}00`);
    if (!e.once && !e.allDay) lines.push(`RRULE:FREQ=WEEKLY${e.byDay ? `;BYDAY=${e.byDay}` : ""}`);
    if (e.location) lines.push(`LOCATION:${e.location}`);
    lines.push("END:VEVENT");
  });
  lines.push("END:VCALENDAR");
  return Buffer.from(lines.join("\r\n") + "\r\n");
}

const FIRST = ics([
  { summary: "DSA Lecture", day: 1, byDay: "MO,WE", start: "09:00", end: "10:00", location: "LT-1" },
  { summary: "Thermo - Lab", day: 4, start: "14:00", end: "16:00", location: "Heat Lab" },
  { summary: "Dentist", day: 2, start: "17:00", end: "17:30", once: true },
  { summary: "Holiday", day: 5, start: "00:00", end: "00:00", allDay: true },
]);

async function openImport(page: Page) {
  await page.goto("/schedule");
  await expect(page.getByRole("heading", { name: "Schedule" })).toBeVisible();
  await page.getByRole("button", { name: "Import calendar file (.ics)" }).click();
  await expect(page.getByRole("region", { name: "Import a calendar file" })).toBeVisible();
}

async function upload(page: Page, name: string, buffer: Buffer) {
  await page.getByLabel("Choose a calendar file").setInputFiles({ name, mimeType: "text/calendar", buffer });
}

const slotsNamed = (page: Page, name: string) => page.locator("[data-slot-id]").filter({ has: page.getByText(name, { exact: true }) });

test("review, fix the subjects, confirm: the classes land in the week, fly there, and the pick is remembered as an alias", async ({ page }) => {
  await seedFreshSemester(page);
  await openImport(page);
  await upload(page, "week.ics", FIRST);

  await expect(page.getByRole("status").filter({ hasText: "Found 3 weekly classes in week.ics" })).toBeVisible();
  await expect(page.getByText("2 other events left out", { exact: false })).toBeVisible();
  const rows = page.locator("[data-review-row]");
  await expect(rows).toHaveCount(3);

  // Thermo matched by its name; "DSA" means nothing yet, so those two rows hold the confirm back
  const thermo = page.getByLabel("Subject for Thermo - Lab");
  await expect(thermo.locator("option:checked")).toHaveText("Thermodynamics");
  await expect(page.getByLabel("Kind of class for Thermo - Lab")).toHaveValue("lab");
  const dsa = page.getByLabel("Subject for DSA Lecture");
  await expect(dsa).toHaveCount(2);
  await expect(page.getByText("2 rows need attention")).toBeVisible();
  await expect(page.getByRole("button", { name: "Add 3 classes" })).toBeDisabled();

  await dsa.nth(0).selectOption({ label: "Data Structures" });
  await dsa.nth(1).selectOption({ label: "Data Structures" });

  // leaving a row out draws a line through it and changes the count; putting it back undoes both
  const wed = page.getByRole("checkbox", { name: /Add DSA Lecture, Wednesday/ });
  await wed.uncheck();
  await expect(page.getByRole("button", { name: "Add 2 classes" })).toBeEnabled();
  await wed.check();

  // watch for the flight: each row's snapshot group is named after the slot it becomes
  await page.evaluate(() => {
    const seen = new Set<string>();
    (window as unknown as { __flights: Set<string> }).__flights = seen;
    const look = () => {
      for (const a of document.getAnimations()) {
        const p = (a.effect as KeyframeEffect | null)?.pseudoElement;
        if (p?.startsWith("::view-transition-group(slot-fly-")) seen.add(p);
      }
      if (seen.size < 3) requestAnimationFrame(look);
    };
    requestAnimationFrame(look);
  });
  await page.getByRole("button", { name: "Add 3 classes" }).click();

  await expect(page.getByRole("status").filter({ hasText: "Added 3 classes from week.ics." })).toBeVisible();
  await expect(page.getByRole("region", { name: "Import a calendar file" })).toHaveCount(0);
  await expect(slotsNamed(page, "Data Structures")).toHaveCount(2);
  await expect(slotsNamed(page, "Thermodynamics")).toHaveCount(1);
  await expect.poll(() => page.evaluate(() => (window as unknown as { __flights: Set<string> }).__flights.size)).toBe(3);
  // the names are only on for the flight
  await expect.poll(() => page.evaluate(() => [...document.querySelectorAll<HTMLElement>("[data-slot-id]")].filter((el) => el.style.viewTransitionName).length)).toBe(0);

  await page.reload();
  await expect(slotsNamed(page, "Data Structures")).toHaveCount(2);

  // a second file: "DSA" now matches Data Structures (the alias it learned), and the lab already in the week isn't ticked
  await page.getByRole("button", { name: "Import calendar file (.ics)" }).click();
  await upload(
    page,
    "more.ics",
    ics([
      { summary: "DSA Tutorial", day: 5, start: "11:00", end: "12:00" },
      { summary: "Thermo - Lab", day: 4, start: "14:00", end: "16:00" },
    ]),
  );
  await expect(page.getByLabel("Subject for DSA Tutorial").locator("option:checked")).toHaveText("Data Structures");
  await expect(page.getByLabel("Kind of class for DSA Tutorial")).toHaveValue("tutorial");
  await expect(page.getByRole("checkbox", { name: /Add Thermo - Lab/ })).not.toBeChecked();
  await expect(page.getByText("Already in your week")).toBeVisible();
  await page.getByRole("button", { name: "Add 1 class" }).click();
  await expect(slotsNamed(page, "Data Structures")).toHaveCount(3);
  await expect(slotsNamed(page, "Thermodynamics")).toHaveCount(1);
});

test("a file dragged over the drop zone marches its border; dropping it reads it", async ({ page }) => {
  await seedFreshSemester(page);
  await openImport(page);
  const zone = page.locator(".ics-drop");
  const text = FIRST.toString("utf8");
  await zone.evaluate((el, body) => {
    const dt = new DataTransfer();
    dt.items.add(new File([body], "dropped.ics", { type: "text/calendar" }));
    (window as unknown as { __dt: DataTransfer }).__dt = dt;
    el.dispatchEvent(new DragEvent("dragenter", { bubbles: true, cancelable: true, dataTransfer: dt }));
    el.dispatchEvent(new DragEvent("dragover", { bubbles: true, cancelable: true, dataTransfer: dt }));
  }, text);
  await expect(zone).toHaveAttribute("data-over", "");
  await expect.poll(() => page.locator(".ics-drop-border").evaluate((el) => el.getAnimations().length)).toBe(1);
  await zone.evaluate((el) => {
    const dt = (window as unknown as { __dt: DataTransfer }).__dt;
    el.dispatchEvent(new DragEvent("drop", { bubbles: true, cancelable: true, dataTransfer: dt }));
  });
  await expect(page.getByRole("status").filter({ hasText: "Found 3 weekly classes in dropped.ics" })).toBeVisible();
});

test("a file that isn't a calendar says so, and nothing changes", async ({ page }) => {
  await seedFreshSemester(page);
  await openImport(page);
  await upload(page, "notes.ics", Buffer.from("just some notes\n"));
  await expect(page.getByRole("alert").filter({ hasText: "That file isn’t a calendar (.ics)." })).toBeVisible();
  await expect(page.locator("[data-review-row]")).toHaveCount(0);
});

test("on a phone the review rows stack and the page doesn't scroll sideways", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await seedFreshSemester(page);
  await openImport(page);
  await upload(page, "week.ics", FIRST);
  await expect(page.locator("[data-review-row]")).toHaveCount(3);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  const box = (await page.getByLabel("Subject for Thermo - Lab").boundingBox())!;
  expect(box.x + box.width).toBeLessThanOrEqual(375);
  expect(box.height).toBeGreaterThanOrEqual(36);
});

for (const theme of ["light", "dark"] as const) {
  test(`axe: no WCAG A/AA violations with the review table open (${theme})`, async ({ page }) => {
    await seedFreshSemester(page);
    await page.evaluate((t) => localStorage.setItem("cadence:prefs", JSON.stringify({ theme: t, mode: t, reducedMotion: true })), theme);
    await openImport(page);
    await upload(page, "week.ics", FIRST);
    await expect(page.locator("[data-review-row]")).toHaveCount(3);
    await page.getByRole("checkbox", { name: /Add DSA Lecture, Wednesday/ }).uncheck();
    // the "Found …" header fades in; axe must not read it mid-fade (blended colours fail contrast)
    await expect
      .poll(() => page.getByRole("status").first().evaluate((el) => getComputedStyle(el.parentElement!).opacity))
      .toBe("1");
    await page.evaluate(axeSource);
    const violations = await page.evaluate(async () => {
      // @ts-expect-error injected above
      const r = await window.axe.run(document, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] } });
      return r.violations.map((v: { id: string; nodes: { html: string }[] }) => `${v.id}: ${v.nodes[0]?.html.slice(0, 160)}`);
    });
    expect(violations).toEqual([]);
  });
}

test("with reduced motion the classes are added without a flight", async ({ page }) => {
  await seedFreshSemester(page);
  await page.evaluate(() => localStorage.setItem("cadence:prefs", JSON.stringify({ reducedMotion: true })));
  await openImport(page);
  await upload(page, "week.ics", ics([{ summary: "Thermo - Lab", day: 4, start: "14:00", end: "16:00" }]));
  await page.getByRole("button", { name: "Add 1 class" }).click();
  await expect(slotsNamed(page, "Thermodynamics")).toHaveCount(1);
  expect(await page.evaluate(() => document.getAnimations().filter((a) => (a.effect as KeyframeEffect | null)?.pseudoElement?.includes("slot-fly")).length)).toBe(0);
});
