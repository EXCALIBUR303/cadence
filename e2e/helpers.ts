import { expect, type Page } from "@playwright/test";
import { makeSamplePdf } from "../lib/dev/sample-pdf";

/** Seed a believable semester (7 subjects, no timetable) through the dev tools page. */
export async function seedFreshSemester(page: Page) {
  await page.goto("/dev/pulse");
  await page.getByRole("button", { name: "Fresh (as after onboarding)" }).click();
  // the semester exists once the Pulse stops saying "No schedule yet"
  await expect(page.getByText("Seeded: Fresh (as after onboarding)")).toBeVisible();
}

type Marks = Parameters<typeof makeSamplePdf>[0]["marks"];

export function samplePdf(title: string, pages: number, marks?: Marks): { name: string; mimeType: string; buffer: Buffer } {
  return { name: `${title}.pdf`, mimeType: "application/pdf", buffer: Buffer.from(makeSamplePdf({ title, pages, prose: true, marks })) };
}

/** Go to the first subject and upload one generated PDF; returns once its card is there. */
export async function uploadFirstPdf(page: Page, title = "Entropy notes", pages = 60, marks?: Marks) {
  await page.goto("/subjects");
  await page.getByRole("link", { name: /Open .*|.+/ }).first().waitFor();
  await page.locator('main a[href^="/subjects/"]').first().click();
  await page.waitForURL(/\/subjects\/[^/]+$/);
  await page.locator('input[type="file"]').first().setInputFiles(samplePdf(title, pages, marks));
  const card = page.getByRole("link", { name: `Open ${title}` });
  await expect(card).toBeVisible({ timeout: 30_000 });
  return card;
}

/**
 * Freeze "now" at HH:MM today for the page (Date only: timers keep running).
 * Call before the first goto. The dev seeds shift the app clock to 12:00 through an offset that
 * a production build forgets on reload, so a fixed real clock is what keeps reloads stable.
 */
export async function fixClock(page: Page, hour = 12, minute = 0) {
  const d = new Date();
  d.setHours(hour, minute, 0, 0);
  await page.clock.setFixedTime(d);
}

/** Clock time for a spec: E2E_HOUR=9 npm run e2e:all (default 12). */
export const specHour = Number(process.env.E2E_HOUR ?? 12);
