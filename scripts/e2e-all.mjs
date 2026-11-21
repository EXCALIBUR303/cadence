// Runs every e2e spec file in its own Playwright process (this environment kills a browser
// roughly 30 s into a long run). Usage: npm run e2e:all   |   E2E_HOUR=9 npm run e2e:all
// The first process builds and serves the app on :3102; the rest reuse it.
import { readdirSync } from "node:fs";
import { spawnSync } from "node:child_process";

const specs = readdirSync(new URL("../e2e", import.meta.url)).filter((f) => f.endsWith(".spec.ts")).sort();
const failed = [];
for (const spec of specs) {
  console.log(`\n=== ${spec} ===`);
  // exact path (a bare "a11y.spec.ts" would also match perf-a11y.spec.ts)
  const run = (extra = []) => spawnSync("npx", ["playwright", "test", `e2e/${spec.replaceAll(".", "\\.")}`, ...extra], { stdio: "inherit", env: process.env });
  let r = run();
  // the browser can be killed mid-run here: retry only what failed, once
  if (r.status !== 0) {
    console.log(`--- retrying failed tests of ${spec} ---`);
    r = run(["--last-failed"]);
  }
  if (r.status !== 0) failed.push(spec);
}
console.log(failed.length ? `\nFAILED: ${failed.join(", ")}` : `\nAll ${specs.length} spec files passed`);
process.exit(failed.length ? 1 : 0);
