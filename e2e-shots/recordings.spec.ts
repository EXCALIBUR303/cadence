import { chromium, test } from "@playwright/test";
import { mkdirSync, mkdtempSync, renameSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

/**
 * Checkpoint 2 and 3 recordings: each landing concept on desktop, tablet and phone, and with
 * reduced motion. Writes docs/v3/cp2/<concept>-<device>.webm. Not a test suite.
 *   npm run start -- -p 3101 ; npx playwright test -c playwright.shots.config.ts e2e-shots/recordings.spec.ts
 */
const BASE = process.env.BASE_URL ?? "http://localhost:3101";
const OUT = "docs/v3/cp2";
mkdirSync(OUT, { recursive: true });

const DEVICES = {
  desktop: { width: 1440, height: 900, phone: false, reduced: false },
  tablet: { width: 834, height: 1112, phone: false, reduced: false },
  phone: { width: 390, height: 844, phone: true, reduced: false },
  reduced: { width: 1440, height: 900, phone: false, reduced: true },
} as const;

for (const concept of (process.env.CONCEPTS?.split(",") ?? ["blueprint", "desk", "orbit", "gate"]) as ("blueprint" | "desk" | "orbit" | "gate")[]) {
  for (const [name, d] of Object.entries(DEVICES)) {
    test(`record ${concept} ${name}`, async () => {
      const dir = mkdtempSync(join(tmpdir(), "cadence-rec-"));
      const browser = await chromium.launch({ channel: "chrome", args: ["--use-gl=angle", "--use-angle=metal", "--enable-gpu"] });
      const ctx = await browser.newContext({
        baseURL: BASE,
        viewport: { width: d.width, height: d.height },
        deviceScaleFactor: 1,
        isMobile: d.phone,
        hasTouch: d.phone,
        reducedMotion: d.reduced ? "reduce" : "no-preference",
        recordVideo: { dir, size: { width: d.width, height: d.height } },
      });
      await ctx.addInitScript(() => localStorage.setItem("cadence:prefs", JSON.stringify({ theme: "light", reducedMotion: false, accent: "iris" })));
      const page = await ctx.newPage();
      await page.goto(concept === "gate" ? "/welcome/gate?gate=3d" : `/welcome/${concept}`);
      await page.waitForTimeout(concept === "orbit" ? 3500 : 5500);
      if (!d.phone && !d.reduced) {
        // a little interaction: the pointer over the scene, a hover on a part
        const stage = page.locator("[data-stage], [data-orbit-stage], section[data-gate]").first();
        const box = await stage.boundingBox();
        if (box) {
          await page.mouse.move(box.x + box.width * 0.7, box.y + box.height * 0.4, { steps: 12 });
          await page.waitForTimeout(900);
          await page.mouse.move(box.x + box.width * 0.3, box.y + box.height * 0.6, { steps: 12 });
          await page.waitForTimeout(900);
        }
      }
      if (concept === "gate" && !d.reduced) {
        // and the way in: Enter dollies the camera through the arch
        await page.getByRole("link", { name: "Enter", exact: true }).click().catch(() => undefined);
        await page.waitForTimeout(2600);
      }
      await ctx.close();
      await browser.close();
      const file = readdirSync(dir).find((f) => f.endsWith(".webm"));
      if (file) renameSync(join(dir, file), `${OUT}/${concept}-${name}.webm`);
    });
  }
}
