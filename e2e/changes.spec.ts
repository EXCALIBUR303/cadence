import { expect, test, type Page } from "@playwright/test";
import { fixClock } from "./helpers";

/**
 * Stage 4: one-off changes to the week. The busy seed puts a Signals & Systems lab today at
 * 12:14–14:00; the clock is fixed at 12:00 so the Pulse counts down to it.
 */
async function seed(page: Page) {
  await fixClock(page, 12);
  await page.goto("/dev/pulse");
  await page.getByRole("button", { name: "8 subjects · 3 exams" }).click();
  await expect(page.getByText("Seeded: 8 subjects · 3 exams")).toBeVisible();
  await page.goto("/today");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
}

const ribbon = (page: Page) => page.getByLabel("Today's classes");

test("moving today's class shows the new time in the Ribbon, the instrument, the Week view, the Pulse and Changes; Undo restores it", async ({ page }) => {
  await seed(page);
  const block = ribbon(page).getByRole("button", { name: /^Signals & Systems/ });
  const arc = page.locator("svg path[role=button][aria-label^='Signals & Systems']");
  const pulse = page.locator("[data-pulse]");
  await expect(pulse).toHaveAttribute("aria-label", /^Signals & Systems 14 minutes/);

  await block.click();
  await page.getByRole("button", { name: "Move today’s class…" }).click();
  const form = page.getByRole("form", { name: /^Move Signals & Systems/ });
  // an end before the start is refused, in place
  await form.getByLabel("Starts").fill("15:00");
  await form.getByRole("button", { name: "Move class" }).click();
  await expect(form.getByRole("alert")).toContainText("end after it starts");
  // a time on top of another class is allowed, with a warning
  await form.getByLabel("Ends").fill("16:30");
  await expect(form.getByRole("status")).toHaveText("Overlaps Thermodynamics 16:00–17:00.");
  await form.getByLabel("Starts").fill("12:46");
  await form.getByLabel("Ends").fill("14:00");
  await expect(form.getByRole("status")).toHaveCount(0);
  await form.getByLabel("Room").fill("Lab 3");
  await form.getByRole("button", { name: "Move class" }).click();
  await expect(form).toBeHidden();

  await expect(block).toHaveAttribute("aria-label", /12:46–14:00, moved$/);
  await expect(arc).toHaveAttribute("aria-label", /12:46 to 14:00, moved$/);
  await expect(pulse).toHaveAttribute("aria-label", /^Signals & Systems 46 minutes/);

  await page.getByRole("radio", { name: "Week", exact: true }).click();
  await expect(page.locator('[title^="Signals & Systems · 12:46–14:00 · moved"]')).toHaveCount(1);
  await page.getByRole("radio", { name: "Day", exact: true }).click();

  // the popover says what happened
  await block.click();
  await expect(page.getByText("Moved, for today only.")).toBeVisible();
  await expect(page.getByRole("dialog").getByText("Lab 3")).toBeVisible(); // (the Next class tile shows the room too)
  await expect(page.locator("[data-tile='next-class']")).toContainText("12:46");
  await page.keyboard.press("Escape");

  // the Changes list under the Schedule's week matches
  await page.goto("/schedule");
  const changes = page.getByRole("list", { name: "Upcoming changes" });
  await expect(changes.locator("li")).toHaveCount(1);
  await expect(changes.locator('li[data-change="moved"]')).toContainText("Signals & Systems");
  await expect(changes.locator('li[data-change="moved"]')).toContainText("12:46–14:00 · Lab 3");

  // Undo from Today puts it back at its usual time
  await page.goto("/today");
  await block.click();
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(block).toHaveAttribute("aria-label", /12:14–14:00$/);
  await expect(arc).not.toHaveAttribute("aria-label", /moved/);
  await expect(pulse).toHaveAttribute("aria-label", /^Signals & Systems 14 minutes/);

  await page.goto("/schedule");
  await expect(page.getByText("No changes coming up.")).toBeVisible();
});

test("an extra class from ⌘K appears on Today and in Changes, and Remove takes it away", async ({ page }) => {
  await seed(page);
  await page.keyboard.press("ControlOrMeta+k");
  await page.getByPlaceholder(/Search subjects/).fill("extra class");
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog", { name: "Extra class" });
  await expect(dialog).toBeVisible();
  await dialog.getByLabel("Subject").selectOption({ label: "Thermodynamics" });
  await dialog.getByLabel("Starts").fill("18:30");
  await dialog.getByLabel("Ends").fill("19:30");
  await dialog.getByRole("button", { name: "Add extra class" }).click();
  await expect(dialog).toBeHidden();

  const extra = ribbon(page).getByRole("button", { name: /^Thermodynamics 18:30–19:30, extra class$/ });
  await expect(extra).toBeVisible();
  // the regular Thermodynamics class is untouched
  await expect(ribbon(page).getByRole("button", { name: /^Thermodynamics 16:00–17:00$/ })).toBeVisible();

  await page.goto("/schedule");
  const row = page.getByRole("list", { name: "Upcoming changes" }).locator('li[data-change="extra"]');
  await expect(row).toContainText("Thermodynamics");
  await expect(row).toContainText("18:30–19:30");
  await row.getByRole("button", { name: /^Remove/ }).click();
  await expect(page.getByText("No changes coming up.")).toBeVisible();

  await page.goto("/today");
  await expect(ribbon(page).getByRole("button", { name: /^Thermodynamics/ })).toHaveCount(1);
});

test("a class moved onto another one shares the Ribbon row with it instead of covering it", async ({ page }) => {
  await seed(page);
  const block = ribbon(page).getByRole("button", { name: /^Signals & Systems/ });
  await block.click();
  await page.getByRole("button", { name: "Move today’s class…" }).click();
  const form = page.getByRole("form", { name: /^Move Signals & Systems/ });
  await form.getByLabel("Starts").fill("15:30");
  await form.getByLabel("Ends").fill("16:30");
  await form.getByRole("button", { name: "Move class" }).click();
  await expect(block).toHaveAttribute("aria-label", /15:30–16:30, moved$/);

  const thermo = ribbon(page).getByRole("button", { name: /^Thermodynamics 16:00/ });
  await expect(async () => {
    const a = (await block.boundingBox())!;
    const b = (await thermo.boundingBox())!;
    // stacked in two lanes: they overlap in time, never on screen
    expect(a.y + a.height).toBeLessThanOrEqual(b.y + 0.5);
  }).toPass();
});

test("skipping a moved class and pressing Undo brings back the moved time", async ({ page }) => {
  await seed(page);
  const block = ribbon(page).getByRole("button", { name: /^Signals & Systems/ });
  await block.click();
  await page.getByRole("button", { name: "Move today’s class…" }).click();
  const form = page.getByRole("form", { name: /^Move Signals & Systems/ });
  // Back returns to the popover's first face with focus on "Move…", and reopening starts there too
  await form.getByRole("button", { name: "Back", exact: true }).click();
  await expect(page.getByRole("button", { name: "Move today’s class…" })).toBeFocused();
  await page.getByRole("button", { name: "Move today’s class…" }).click();
  await form.getByLabel("Starts").fill("12:46");
  await form.getByRole("button", { name: "Move class" }).click();
  await expect(block).toHaveAttribute("aria-label", /12:46–14:00, moved$/);

  await block.click();
  await page.getByRole("button", { name: "Skipping today" }).click();
  await expect(block).toHaveAttribute("aria-label", /Skipped, 12:46 to 14:00$/);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(block).toHaveAttribute("aria-label", /12:46–14:00, moved$/);
});
