import { defineConfig, devices } from "@playwright/test";

/**
 * End-to-end flows against the PRODUCTION build (that's what students get, and it
 * catches things `next dev` hides). Uses the Chrome already on the machine, so no
 * browser download. Run `npm run e2e`; it builds and serves the app itself.
 */
const PORT = 3102;

export default defineConfig({
  testDir: "./e2e",
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [["list"]],
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    acceptDownloads: true,
    // every test starts with an empty IndexedDB (a fresh context)
    ...devices["Desktop Chrome"],
    channel: "chrome",
    viewport: { width: 1280, height: 860 },
  },
  webServer: {
    command: `npm run build && npm run start -- -p ${PORT}`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: true,
    timeout: 240_000,
    stdout: "ignore",
  },
});
