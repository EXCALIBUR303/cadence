# Cadence V3: final audit (Phase 5)

Claude Opus 5.5, effort High (checked with `get_session` before starting). 2026-11-28. Audited at commit `ff07fdb` (Phase 3 T1–T15, ★1–★7, Phase 4 rounds 1 and 2) against `ARCHITECTURE.md` (with Amendment A) and `TASKS.md`.

## Verdict

**V3 meets the brief.** The audit found one pre-existing safety issue and one accessibility item from §7 that had not been built; both are now fixed (see "Fixes after the audit" at the end). Everything else either passes or is a known, documented trade-off.

## Gates (§7), run fresh for this audit

| Gate | Result |
|---|---|
| `npm run typecheck` | pass |
| `npm run lint` | pass: 0 errors, 1 warning (an unused variable in the screenshot script `e2e-shots/t14-sweep.spec.ts`, not app code) |
| `npm test` | pass: 505 tests in 45 files |
| `node scripts/check-contrast.mjs` | pass: all pairs |
| `npm run build` | pass (built by the e2e run) |
| `node scripts/check-ocr-bundle.mjs` | pass: no page loads the OCR bundle up front |
| `npm run e2e:all` | pass: all 45 spec files on a fresh production build. `blueprint`, `desk`, `gate`, `orbit` and `schedule` needed their one retry (the harness browser kill, below), as at every checkpoint |

## Findings, most serious first

### 1. High (pre-existing, from V2): a link can wipe a user's data
`/dev/pulse` ships in the production build. Opening `/dev/pulse?demo=busy` (or `?demo=study`) runs `seedTodayDemo`, whose first step is `clearAll` → `repos.wipe()`: every subject, PDF, note and deadline on the device is deleted and replaced with demo data, with no confirmation. The same page passes its `go` parameter straight to `router.replace`, so the link can also send the user to any address afterwards.
- **Where:** `components/dev/pulse-dev-tools.tsx:52–73`, `lib/dev/demo.ts:91,137`. The page also has a one-click "Wipe all data" button.
- **Exposure today:** low. The repository has no remote and is not deployed, so this needs someone to open a crafted link to wherever Cadence runs. It becomes high as soon as Cadence is hosted.
- **Why it exists:** the V2 stage 12 audit and the whole e2e suite seed through this page on a production build.
- **Recommended fix (small, keeps the tests working):** when the device already has data, `?demo=` shows "This replaces everything on this device" with a hold-to-confirm instead of running; the wipe button gets the same hold-to-confirm; `go` accepts only same-site paths (starts with `/`, not `//`). The e2e suite seeds fresh browsers, so it would not notice.
- **Status:** fixed after the audit, on Sid's "Fix both" (below).

### 2. Medium (V3, §7): charts have no text summary
§7 asks for a `<figcaption>` on each chart, written from the same `lib/analytics` result ("You read 3 h 10 min this week, most on Wednesday"). It was not built. Every chart does have a heading, a one-line description and a "Show as table" view with the exact numbers, so a screen-reader user can get the data, but not the one-sentence answer the brief promised.
- **Status:** fixed after the audit (below).

### 3. Low (V3, accepted trade-offs, documented in `PROGRESS.md`)
- **Orbit misses its MotionScore budget** (§5.2 says A; it scores B). Blueprint scores C and Desk B; their §5 budgets are byte sizes, not MotionScore. Choosing the production concept is still your decision, and that concept is where the remaining motion work should go.
- **Chart motion differs from §2.3.6.** The 30 ms bar stagger and the 450 ms data tween were replaced in T15 by one compositor-only fade per chart, because Recharts' own growth animation scored D. Reduced motion still renders final values at once.
- **The charts chunk is split by route, not "loaded on view"** (§7). Only `/progress` (and the dev gallery) imports `components/charts`, so Today never loads Recharts. The effect the brief wanted is there.

### 4. Low (pre-existing, from V2)
- Onboarding's field tiles use `whileHover` on elements that also carry a `layoutId` (`components/onboarding/steps-programme.tsx:48–54`). §2.3.5 forbids this on cards; these are picker tiles, and no glitch was seen. Leave unless it shows.
- The e2e harness here kills a browser about 30 s into a spec file; `e2e:all` retries failed tests once. Every checkpoint since ★1 has needed those retries. It is the environment, not the app, but it means one flaky run is not evidence of a bug.

## What was checked and passes

- **Engine ownership (§2.1):** GSAP only in `components/landing/**`, Three only in `components/landing/gate/**`, Recharts only in `components/charts/**`, Motion+ only in `components/motion/**`, all by grep and by the ESLint rules. The two infinite loops in components (`border-beam`, `today-preview`) are only on the `/dev/today-preview` page.
- **App routes never loop:** `perf-a11y.spec.ts` (idle Today) and the reduced-motion walkthrough (13 routes, OS and in-app) find no running infinite animation.
- **Dependencies (§8):** `@radix-ui/react-slot` removed; React pinned to 19.3.0 for Fiber; `drei` not added.
- **A8:** every navigation item leads to a route that exists (Analytics, Pulse, Calendar arrived with T11–T13).
- **No invented data (§4.1, A3):** Today's tasks are real deadlines and exams sorted by urgency, with no priority field; every chart reads `lib/analytics`, with empty states in words. Demo data only enters through the dev seeds (but see finding 1).
- **Out of scope, respected:** the file-import workflow was not built. `RootGate` and `/welcome` are unchanged until you choose a concept.
- **Required e2e exist:** each landing (load, Skip intro, Enter, reduced motion), orbit keyboard, chart values against the functions, `?date=` read-only, Focus start/pause/reset/completion, Month click-through, the bell, phone overflow, and axe in light, dark and Auto palettes.
- **Storage reads are guarded:** every `localStorage` / `sessionStorage` parse added in V3 sits in `try` with a type check; the only `dangerouslySetInnerHTML` is the pre-paint theme script, built from the app's own code.
- **CLS on Today** is measured in `perf-a11y.spec.ts` through the entrance and the scroll reveals, and asserted at 0.01 or less (§7 says 0; 0.01 is the test's tolerance).

## Open items carried from Phase 4
- The Subject page lists each unit as its own wide section with one narrow card; a subject with one PDF per unit scrolls long. A layout change to the sortable board, so it waits for you.
- `docs/reference` (114 MB of media) is on disk but not in git, and was recorded before the Phase 4 polish.

## Recommended next step
Choose the production landing concept; then bring that one to its budget (finding 3).

## Fixes after the audit (Opus 5.5, High; Sid: "Fix both")

**Finding 1, the dev page.**
- A `?demo=` link now seeds by itself only on an empty device. On a device with a semester it shows "Replace your data with the demo?" (an `alertdialog`) with **Hold to replace my data** and **Keep my data**; nothing runs until the hold completes.
- **Wipe all data** is a hold-to-confirm (a click does nothing).
- `?go=` passes through `lib/dev/safe-path.ts`: only a path on this site is followed; `https://…`, `//host`, `/\host`, control characters and anything else fall back to `/today`.
- The page's own text no longer claims it isn't in production builds; it says it is in every build, linked from nowhere, and that the demo buttons replace everything on the device.
- Tests: `tests/safe-path.test.ts` (3), `e2e/dev-guard.spec.ts` (4: outside `go` falls back; data present asks and Keep my data leaves it; hold replaces and goes on; Wipe needs a hold). `e2e/backup.spec.ts` and two screenshot scripts now hold instead of click.
- Every existing e2e still seeds through `?demo=`, on fresh browsers, so none of them meets the question.

**Finding 2, chart summaries.**
- `lib/analytics/summary.ts`: one pure function per chart, from the same result the chart draws (for example "You read 4 h 55 min in the last 7 days, most on Wed 25 Nov (1 h 20 min); 3 focus blocks completed."). `ChartFrame` takes a `summary`, shows it under the header and names it as the chart's `aria-describedby`. All seven Analytics charts pass theirs; the activity sentence follows the 7 / 28 day switch.
- A `<figure>`/`<figcaption>` pair was not used: each chart is a labelled `section` landmark already, and `aria-describedby` gives a screen reader the same sentence without changing that structure.
- Tests: `tests/analytics-summary.test.ts` (13, the exact wording), `e2e/chart-summary.spec.ts` (2: all seven charts show a sentence and are described by it; the activity sentence follows the range).

**Gates after the fixes:** typecheck, lint (0 errors, the same 1 warning), 521 unit tests in 47 files, contrast, the production build, the OCR-bundle check, and `e2e:all`: all 47 spec files pass. One file, `shell`, failed on the first full run because of the fix itself: its sidebar test seeded the demo twice in one browser, and the second link now (rightly) asked first. The test now seeds once and switches the theme; it passes. `blueprint`, `desk`, `gate`, `orbit` and `today` needed their usual one retry (the harness browser kill). Not checked: the screenshot scripts in `e2e-shots/` (not part of the suite) may also seed twice in one browser somewhere; if one stops at the question, seed once or open a new context.
