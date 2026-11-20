import { defineConfig } from "@playwright/test";

/**
 * Screenshot + screen-recording capture of the whole app (not a test suite).
 * Needs the production server running:  npm run build && npm run start -- -p 3101
 * Then:  npm run shots        (writes docs/gallery/*.png and *.webm)
 */
export default defineConfig({
  testDir: "./e2e-shots",
  timeout: 600_000,
  workers: 1,
  reporter: [["list"]],
  use: { baseURL: process.env.BASE_URL ?? "http://localhost:3101", actionTimeout: 10_000 },
});
