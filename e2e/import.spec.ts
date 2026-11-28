import { expect, test, type Page } from "@playwright/test";
import { samplePdf, seedFreshSemester } from "./helpers";

/**
 * Import from laptop (docs/v3/IMPORT-FLOW.md): choose files → subject and unit → details → import,
 * all with real generated PDFs read by pdf.js. Split from import-more.spec.ts (~30 s per file).
 */
const dialog = (page: Page) => page.getByTestId("import-dialog");

async function openFirstSubject(page: Page) {
  await page.goto("/subjects");
  await page.locator('main a[href^="/subjects/"]').first().click();
  await page.waitForURL(/\/subjects\/[^/]+$/);
  return (await page.locator("main h1").first().innerText()).replace("✎", "").trim();
}

test("from a subject page: two PDFs into a new unit, one renamed, a non-PDF left out", async ({ page }) => {
  await seedFreshSemester(page);
  const subject = await openFirstSubject(page);
  await page.getByRole("button", { name: "Import into a unit…" }).click();
  await expect(page.getByTestId("import-step")).toHaveText("Step 1 of 3: Choose files");
  await expect(dialog(page).getByRole("button", { name: "Choose PDFs" })).toBeFocused();

  await dialog(page).locator('input[type="file"]').setInputFiles([
    samplePdf("Unit_1 arrays", 4),
    samplePdf("Hash tables", 6),
    { name: "notes.txt", mimeType: "text/plain", buffer: Buffer.from("hello") },
  ]);
  await expect(dialog(page).locator('[data-testid="staged-file"][data-status="ready"]')).toHaveCount(2, { timeout: 30_000 });
  await expect(dialog(page).getByText("Left out: only PDF files are supported for now.")).toBeVisible();
  await expect(dialog(page).getByText("4 pages")).toBeVisible();

  await dialog(page).getByRole("button", { name: "Next" }).click();
  await expect(page.getByTestId("import-step")).toHaveText("Step 2 of 3: Subject and unit");
  await expect(page.getByTestId("import-step")).toBeFocused();
  // opened from the subject page, so that subject is already chosen
  await expect(dialog(page).getByLabel("Subject")).toHaveValue(/.+/);
  await expect(dialog(page).getByLabel("Subject").locator("option:checked")).toHaveText(subject);
  await dialog(page).getByLabel("Unit", { exact: true }).selectOption("new");
  // a unit needs a name before moving on
  await dialog(page).getByRole("button", { name: "Next" }).click();
  await expect(dialog(page).getByRole("alert")).toHaveText("Name the new unit.");
  await dialog(page).getByLabel("New unit name").fill("Unit 1 — Linear structures");
  await dialog(page).getByRole("button", { name: "Next" }).click();

  await expect(page.getByTestId("import-step")).toHaveText("Step 3 of 3: Details");
  await expect(dialog(page).getByTestId("import-row")).toHaveCount(2);
  await expect(dialog(page).getByLabel("Title for Unit_1 arrays.pdf")).toHaveValue("Unit 1 arrays");
  await dialog(page).getByLabel("Title for Unit_1 arrays.pdf").fill("Arrays and lists");
  await dialog(page).getByLabel("Unit for Hash tables.pdf").selectOption("unsorted");
  await dialog(page).getByRole("button", { name: "Import 2 PDFs" }).click();

  await expect(dialog(page).getByRole("status")).toHaveText(`2 PDFs added to ${subject} · Unit 1 — Linear structures and Unsorted.`, { timeout: 20_000 });
  await dialog(page).getByRole("button", { name: "Close" }).click();
  await expect(dialog(page)).toHaveCount(0);

  // on the board: the new unit holds the renamed PDF; the other is in Unsorted
  const unit = page.locator("section", { has: page.getByText("Unit 1 — Linear structures", { exact: true }) }).last();
  await expect(unit.getByRole("link", { name: "Open Arrays and lists" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Open Hash tables" })).toBeVisible();
  await expect(unit.getByRole("link", { name: "Open Hash tables" })).toHaveCount(0);
});
