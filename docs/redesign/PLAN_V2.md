# Cadence V2 — Implementation plan (for Sonnet 5.5)

> **Addendum (2026-11-21):** `PLAN_V2_MOTION.md` adds stages 3M (motion system, page transitions, background) and 3L (landing page), an animation spec for every feature, and the model/effort split. Nothing is cut any more; where the two files disagree, the addendum wins.

Written by Opus on 2026-11-21, from `CONCEPT_V2_BRIEF.md` (direction **B, Instrument**, and the full backlog). Read that brief, `DESIGN_DIRECTION.md` and `IMPLEMENTATION_PLAN.md` first: their hard constraints still hold, and this file adds to them. Build one stage at a time, commit after each, and wait for Sid's "continue" between stages.

## 0. Hard constraints (all of `IMPLEMENTATION_PLAN.md` §0 still apply, plus these)

1. **Local-first and private.** Nothing leaves the device. Sun times are computed on the device. Location is opt-in, asked only from a button Sid presses, and stored rounded to 1° (about 100 km) in local prefs only. No network geocoding, no IP lookup, no cloud OCR or vision API.
2. **No looping animation on Today.** "Continuous palette" means the colours are recomputed every 5 minutes and swapped without a transition. It is not a running animation. The only animated theme change is the existing circular reveal, played when light flips to dark or back.
3. **Contrast at every minute of the day.** Every palette state must pass `scripts/check-contrast.mjs`, not just the end points (§3, stage 1).
4. **Data safety.** Any new Dexie table bumps the schema version with a tested upgrade, and backup/restore must include it. A restore of an old (v1) backup must still work. Never two live editors bound to the same note at the same time.
5. **Study Mode stays still.** New Study Mode pieces (search bar, thumbnail rail, notes drawer) open and close with short fades or slides and have no ambient motion.
6. **Reduced motion everywhere** (OS setting or in-app toggle): no reveal, no drawing, no rolling digits; changes are instant.
7. **Verification is real.** Each stage ends with: typecheck, lint, unit tests, production build, the e2e suite (in groups, see stage 0), `check-contrast.mjs`, and screenshots at 375 / 768 / 1440 in the relevant themes that are actually looked at. Shell or Today stages also re-run MotionScore. Report failures as failures.

## 1. Scope

**Direction B, "Instrument":** an Auto (sun) theme with a continuous palette, and the Day Dial promoted to the hero instrument of Today.
**Backlog, all in:** one-row phone header; Pulse frame-thrash fix; per-date class moves and extra classes; subject-level notes page; notes drawer in PDF-only layout; ⌘F search inside PDFs; page-thumbnail rail; perspective (skew) alignment for the trace photo; ICS timetable import; photo-assisted timetable reading ("vision", done locally).
**Not in scope:** cloud sync, accounts, a full-bleed gradient sky (option C), WebGL.

## 2. Dependencies — one by one

| Need | Decision | Why |
|---|---|---|
| Sunrise / sunset / sun position | **No dependency.** Own `lib/sun/solar.ts`, the NOAA solar-position algorithm (~80 lines) | It must also run inside the pre-paint inline script in `app/layout.tsx`, so it has to be tiny and self-contained. `suncalc` (BSD, ~5 KB) works but is unmaintained and can't be inlined cleanly. Tested against NOAA reference values. |
| Palette interpolation (OKLCH) | **No dependency.** Move the OKLCH→sRGB and contrast maths from `scripts/check-contrast.mjs` into `lib/theme/oklch.ts`; the script imports it | One source of truth for the app and the contrast check. |
| Perspective (4-corner) photo alignment | **No dependency.** `lib/schedule/homography.ts`: solve the 8-unknown system, emit a CSS `matrix3d` | About 40 lines, fully unit-testable. |
| ICS import | **No dependency first.** Own `lib/schedule/ics.ts`: unfold lines; VEVENT with DTSTART/DTEND, TZID or floating, RRULE `FREQ=WEEKLY;BYDAY`, `UNTIL`/`COUNT`, EXDATE, SUMMARY, LOCATION | A timetable only needs weekly recurring events. Decision point: if real exports (Google Calendar, Outlook, a university portal) fail on time-zone or RRULE edge cases that take more than half a day to fix, adopt `ical.js` (Mozilla, MPL-2.0, ~70 KB, lazy-loaded only on the import screen). Record the choice in DECISIONS. |
| ⌘F search in PDFs | **No dependency.** pdf.js `getTextContent()` (already installed); matches painted with the CSS Custom Highlight API (`CSS.highlights`), which paints without touching the DOM | Supported in current Chrome, Safari (17.2+) and Firefox (140+). Fallback for older browsers: wrap matched text-layer spans in `<mark>`. |
| Thumbnail rail | **No dependency.** pdf.js render at a low scale into small canvases, virtualised like the page column | Reuses `lib/study/pages.ts` geometry. |
| Notes drawer | **No dependency.** Radix Dialog (installed) as a side sheet, Motion for the slide | Same pattern as other dialogs; inherits `useFocusReturn`. |
| Photo-assisted timetable reading | **`tesseract.js` (Apache-2.0), lazy-loaded, plus a self-hosted `eng` language file (fast model, ~2 MB) in `public/ocr/`** | The only way to read text from a photo with no network service. It loads only when "Read the photo" is pressed on the Schedule screen; it never touches other pages' bundles. Accuracy on timetables is modest, so its output is suggestions the student confirms (stage 11), never silent writes. **This is the first thing to cut** (§6). |
| Cleanup | **Remove `@fontsource/instrument-serif`** | No code imports it since stage 1 of the redesign. |

No other new packages. No GSAP, Three.js, Lottie, UI kits, or a second animation engine.

## 3. Key designs (decided here so Sonnet doesn't have to)

### 3.1 Auto (sun) theme
- **Modes:** `light`, `dark`, `auto`. The prefs `theme` field becomes `mode`, with a migration: a saved `light` or `dark` stays as it is. **A first visit defaults to `auto`.** This replaces "light first" and gets a DECISIONS entry.
- **Sun times:** `solarTimes(date, lat, lon)` returns sunrise, sunset and civil dawn/dusk. **Without location:** longitude is estimated from the time-zone offset (`offset/60 × 15°`) and latitude is set to 20° N. That is wrong for most places but gives sensible 06:00–18:30-ish times; the settings show "approximate". **Polar day/night:** clamp to 06:30–18:30.
- **Location:** Settings has "Use my location for sunrise and sunset". It calls `navigator.geolocation.getCurrentPosition` once, then stores `{ lat, lon }` rounded to 1°. "Forget location" sits beside it. Location is never requested automatically.
- **Phases and palette:** light family = *dawn* (sunrise → +45 min, blush) → *day* (Parchment, as now) → *golden* (sunset −60 min → sunset, warm). Dark family = *dusk* (sunset → civil dusk + 30 min, warm Lamplight) → *night* (Lamplight, as now) → *before dawn* (civil dawn → sunrise, slightly cooler). Inside a family, colours interpolate in OKLCH between keyframes. The light/dark flip happens only at sunrise and sunset, so a palette is never half-light, half-dark.
- **Tokens:** only these change over the day: `--bg`, `--surface-1..3`, `--border*`, the warm wash, `--accent-terracotta`. Text and subject pigments stay fixed per family, which keeps the contrast guarantees simple.
- **Updates:** one `ThemeClock` in the root layout recomputes every 5 minutes, and on `visibilitychange` and focus. It writes the variables on `<html>` in a single `style` assignment, with no CSS transition on those variables. A flip while the page is visible plays the existing circular reveal from the dial's sun (or the header toggle when there is no dial). A flip while hidden happens silently.
- **Pre-paint:** `prefsScript` runs the inlined solar function and sets `data-theme` and the variables before first paint, so there is no flash. Keep the inline script under ~2 KB minified.
- **Header toggle in Auto:** pressing it switches to the other family and holds it **until the next sunrise or sunset**, then Auto resumes. The tooltip says "Dark until sunrise" or "Light until sunset". The Settings menu keeps an explicit Light / Dark / Auto segmented control.
- **Study Mode:** follows the theme, but the PDF paper stays paper (`--paper` is unchanged).
- **Contrast proof:** a Vitest test samples every 10 minutes across four dates (both solstices, both equinoxes) at four latitudes (0°, 17°, 51°, 69°) and checks every text and UI pair from `check-contrast.mjs` at every sample.

### 3.2 Hero instrument (Day Dial promoted)
- **First viewport of Today:** date line, greeting, one-sentence summary, and the instrument on the right (desktop) or centred below the greeting (phone, where it is no longer hidden). A quiet scroll cue sits under it. The exam card, Ribbon, Register and Ledger follow, unchanged as components.
- **Instrument:** a full ring (not a half dial):
  - an outer 24-hour ring, with the night shaded from sunset to sunrise using the same solar function;
  - a middle ring holding the day's classes as subject-coloured arcs (the same popovers and keyboard behaviour as today's dial);
  - an inner ring showing the nearest exam's countdown as a thin progress arc, with the days count in its centre;
  - a sun or moon marker at the real time;
  - tick marks every hour, longer every 3 hours.
- **Motion:** it moves only in response to time or input. Entrance, once per session: the ticks draw with a stagger, the class arcs draw, the centre clock rolls from 00:00 to the current time with `RollingNumber` (the "theatre" moment), and the marker settles. After that the marker moves once a minute with the existing `settle` spring. Nothing loops. Reduced motion shows the final state immediately.
- **Scroll reveal:** sections below the first viewport fade and rise 8 px once as they enter view (`whileInView`, `once: true`), replacing their current entrance stagger. They are never hidden from screen readers or from the page's text.
- **Performance budget:** SVG only. No more than about 40 drawn paths. Stroke drawing (`pathLength`) runs once. MotionScore desktop must stay S.

### 3.3 Class moves and extras
`slotExceptions.move` and `.extra` already exist, and `expandOccurrences` already handles `moved` and `extra`. Only the UI is missing:
- **Ribbon/Dial popover:** a "Move today's class…" form (start, end, room) and "Skipping today".
- **Quick add and ⌘K:** "Extra class…" (subject, date, start, end, room).
- **Schedule:** a "Changes" list (upcoming cancelled, moved and extra classes, each with Undo/Remove), shown under the week grid.
- **Pulse:** reminders follow the moved time, as the engine already supports. A test proves it.

### 3.4 Notes
- **Subject notes page:** route `/subjects/[subjectId]/notes`, using the same `NotesEditor`, bound to `notes.forSubject(subjectId)` (the free subject note already supported by the repository). Opened from the subject page header and from ⌘K.
- **Cross-PDF anchors:** the `pageAnchor` node gains an optional `materialId`. Without it, behaviour is unchanged (backward compatible). On the subject notes page, `@` offers "PDF title · p.N", and clicking opens Study Mode at that page.
- **Drawer in PDF-only layout:** ⌘J (also a top-bar button) opens a right-side sheet holding *the* notes editor. The split-layout editor is unmounted while the drawer is open, so there is never a second instance. The drawer's width is remembered per material, like the split position.

### 3.5 PDF search and thumbnails
- **⌘F in Study Mode:** opens a search bar in the top bar (and stops the browser's own find). Text is extracted per page on demand and cached in memory per material. Pages near the current one go first, then the rest in idle chunks of 10. Matching ignores case and accents and joins words broken across text-layer spans. The bar shows "3 of 41", and Enter / Shift+Enter move through matches. The current match scrolls into view with `scrollToPage(page, y)` and gets a stronger highlight. Esc closes the bar and clears the highlights.
- **⌘K over PDF text (cuttable sub-step):** a new Dexie table `pageText` (`id, materialId, page`), schema v2, filled when a PDF is ingested and backfilled lazily. The search index adds PDF text hits as "Title · p.N". Backup includes the table; a v1 backup restores and backfills.
- **Thumbnail rail:** toggled with ⌘⇧T or a top-bar button and hidden by default. A virtualised column of page thumbnails, the current page outlined, click to jump. Thumbnails are generated in idle time at about 120 px wide and cached in memory only.

### 3.6 Trace photo: perspective alignment
`TraceTransform` becomes `{ corners: [tl, tr, br, bl] }` in grid fractions. `parseTrace` still accepts the old `{ x, y, w, h }` and converts it to a rectangle of corners. In aligning mode there are four corner handles; dragging the photo body moves all four. Rendered with `matrix3d` from `homography.ts`. Unit tests check that the four corners map exactly and that the old format converts.

### 3.7 ICS import, and reading a photo
- **ICS:** Schedule gets "Import calendar file (.ics)". The file is parsed locally. Weekly recurring events become slot proposals in a review table (subject match through the existing `matchSubject` and aliases, kind guessed from the summary, "skip" per row). One-off events can become extra classes. Confirming writes them all in one `createMany` (already all-or-none).
- **Photo reading:** in Trace mode, "Read the photo" runs OCR on the aligned photo. Words that fall inside a grid cell become suggestions in the same review table used by ICS (subject from `matchSubject`, time from the cell). Nothing is written until the student confirms. A progress state is shown, and an error is shown if the language file is missing.

### 3.8 Shell fixes
- **One-row phone header (< 768 px):** wordmark, the compact Pulse (ring and time, title truncated), "+", and a "more" button that opens a small sheet with search, theme and settings. The header is no taller than 64 px. Desktop and tablet are unchanged.
- **Pulse thrash:** drop `layout` from the capsule. The glance list opens as a separate absolutely positioned panel (opacity + y), and capsule width changes are instant. Wrap `Until` in a fixed-width tabular span so rolling digits never re-measure the capsule. Target: MotionScore mobile ≥ A, with no thrash finding pointing at our code.

## 4. Order of work (commit after each stage; each ends with §0.7)

0. **Groundwork.**
   - Deterministic time in e2e: use Playwright's `page.clock` in every Today spec, and persist the dev clock offset in `sessionStorage` so `/dev/pulse` seeds survive a reload.
   - An `npm run e2e:all` script that runs each spec file in its own Playwright process, because this environment kills a browser after about 30 seconds. Use it from now on.
   - Remove `@fontsource/instrument-serif`.
   - Move the OKLCH maths into `lib/theme/oklch.ts`, with the script importing it.
   *Done when:* `e2e:all` passes twice in a row, including the axe spec at two different fixed clock times (09:00 and 13:00).
1. **Sun engine and Auto theme** (§3.1): `lib/sun/solar.ts`, palette keyframes, `ThemeClock`, prefs migration, pre-paint script, Settings control, location opt-in and forget, header-toggle hold.
   *Done when:*
   - sun times are within ±2 minutes of NOAA reference values for 4 cities × 4 dates;
   - the contrast-sampling test passes;
   - there is no flash on load in either family (screenshot taken at first paint with a fixed clock at 07:00 and 21:00);
   - the e2e spec covers: Auto at noon is light, Auto at 22:00 is dark, the toggle holds until the next boundary and then releases, and a saved Light/Dark is untouched by the migration.
2. **Hero instrument** (§3.2): new `components/today/instrument.tsx`, which replaces the masthead dial (the old `day-dial.tsx` is removed once nothing uses it); a centre clock with a rolling entrance; scroll reveals.
   *Done when:*
   - the instrument's popovers, keyboard and skip/undo behave exactly as the dial's did (the existing e2e specs pass with only selector changes);
   - night shading matches `solarTimes`;
   - MotionScore desktop is S and mobile ≥ A;
   - layout shift of the entrance ≤ 0.01;
   - screenshots at 375 / 768 / 1440 in day, golden, dusk and night palettes have been looked at.
   **Opus review checkpoint after this stage** (design and code read-through, 30 minutes).
3. **Shell fixes** (§3.8).
   *Done when:*
   - the phone header is ≤ 64 px (measured);
   - every header action is still reachable by keyboard and touch;
   - MotionScore mobile ≥ A with no thrash finding on `pulse.tsx`;
   - the existing Pulse e2e and unit tests pass.
4. **Class moves and extras** (§3.3).
   *Done when:*
   - moving a class shows it at the new time in the Ribbon, the instrument, the Week view and the Pulse, and Undo restores it;
   - an extra class appears and can be removed;
   - the Changes list matches the repository;
   - unit tests cover the move/extra repository paths and the reminders for a moved class.
5. **Subject notes page and cross-PDF anchors** (§3.4).
   *Done when:*
   - notes typed on the page survive a reload;
   - ⌘K finds them;
   - an `@` anchor to another PDF opens Study Mode at that page;
   - old notes with page-only anchors still work (unit test on a stored document).
6. **Notes drawer in PDF-only layout** (§3.4).
   *Done when:* ⌘J toggles the drawer; typing there and switching back to split loses nothing (e2e); there is never more than one editor instance (asserted in the e2e by counting `.ProseMirror`); focus returns to the PDF on close.
7. **⌘F search in PDFs** (§3.5); then 7b, ⌘K over PDF text with schema v2 (cuttable).
   *Done when:*
   - a 60-page sample PDF finds a phrase on page 37 in under 1 second after opening;
   - match counts are right, including a phrase that spans two text spans;
   - Enter cycles through matches;
   - Esc clears the highlights.
   - For 7b: the v1→v2 upgrade test passes; backup round-trips the new table; a v1 backup restores.
8. **Thumbnail rail** (§3.5).
   *Done when:*
   - a 100-page PDF scrolls the rail at 60 fps (frame sampling as in the stage 9 performance test of the redesign);
   - clicking page 80 jumps there;
   - the rail is hidden by default and remembered per material.
9. **Perspective trace alignment** (§3.6).
   *Done when:* the homography unit tests pass; an old saved transform loads as a rectangle; an e2e drags one corner and the photo's corner follows to within 2 px.
10. **ICS import** (§3.7).
    *Done when:*
    - three fixture files (Google-style with TZID, Outlook-style with floating times and EXDATE, a hand-written minimal one) parse into the expected slots;
    - the review table matches subjects through aliases;
    - confirming creates the slots all-or-none;
    - the ical.js decision is recorded in DECISIONS.
11. **Photo-assisted reading** (§3.7). Cut first if time is short.
    *Done when:* on the sample timetable photo used by the Trace e2e, at least 60% of the classes are suggested correctly; nothing is written without confirmation; the OCR bundle does not appear in the Today or Study route bundles (checked in the build output).
12. **Audit and polish.**
    - Runtime MotionScore on Today, Subjects, Study and Schedule; target S desktop and ≥ A mobile on Today.
    - axe in both families and in the dawn and golden palettes.
    - A pass in the iOS Simulator over Today, Study (drawer, search) and Schedule (move, ICS review).
    - Update docs: `DECISIONS.md`, `MOTION.md`, `MOTION-INVENTORY.md`, the gallery (`npm run shots`, with day and night shots), and `CONCEPT_V2_BRIEF.md` marked complete.

## 5. Risks and mitigations

| Risk | Mitigation |
|---|---|
| A palette between keyframes fails contrast | Text and pigments are fixed per family; only surfaces move; the sampling test (§3.1) covers four latitudes and four dates every 10 minutes |
| Writing CSS variables on `:root` is an F-tier pattern in MotionScore | It isn't animated: one write every 5 minutes with no transition; verify that MotionScore reports no `:root` variable animation |
| A flash of the wrong theme before hydration | The solar function is inlined in `prefsScript`; screenshot at first paint at 07:00 and 21:00 |
| Location permission feels intrusive | Never prompted automatically; button-only, with a stated purpose, a "Forget location" option and 1° rounding; the time-zone fallback works without it |
| DST changes and the device clock changing mid-session | `ThemeClock` recomputes on `visibilitychange` and every 5 minutes; unit tests on the DST dates of 2026 for Europe/London and America/New_York |
| Hidden routes (React Activity) running timers | One global `ThemeClock` in the root layout; the instrument reads its minute from the existing clock store and does no work while its route is hidden |
| Two notes editors overwrite each other | A single mounted editor (drawer or split, never both), asserted in e2e |
| Schema v2 migration breaks restore or old data | Upgrade test from a v1 fixture database; backup format version bump; v1 backups still restore (validated, then backfilled) |
| PDF text extraction is slow on long PDFs | Nearby pages first, idle chunks after, an in-memory cache, cancelled when the PDF closes |
| CSS Custom Highlight API missing | `<mark>` fallback on text-layer spans, feature-detected |
| ICS time-zone edge cases | Three fixtures plus the ical.js decision point (§2) |
| OCR accuracy and bundle weight | Lazy-loaded on one action only; suggestions with confirmation; first to cut |
| Browser kills during e2e | `e2e:all` runs one process per spec (stage 0) |

## 6. If it's too big: cut in this order

1. **Stage 11, photo-assisted reading.** It removes the only new dependency and its download.
2. **Stage 7b, ⌘K over PDF text** (keep ⌘F inside a PDF). It removes the schema migration.
3. **Stage 10, ICS import.**
4. **Stage 8, thumbnail rail.**
5. **Stage 9, perspective alignment** (the current rectangle alignment stays).

**Never cut:** stages 0–6 (the Auto theme, the hero instrument, the shell fixes, class moves, both notes pieces) and stage 12 (the audit).

## 7. Testing summary

- **Unit (Vitest):**
  - solar times against NOAA references;
  - the palette phases and contrast sampling;
  - the prefs migration;
  - the toggle-hold expiry;
  - moved/extra repository paths and reminders;
  - anchor backward compatibility;
  - the text-matching function across spans, with accents;
  - schema v1→v2 upgrade and backup round-trip;
  - homography, and conversion of the old transform;
  - ICS parsing fixtures;
  - OCR word-to-cell mapping (pure function, no OCR in tests).
- **E2E (Playwright, fixed clock):** Auto light/dark and the toggle hold; the instrument popovers and skip/move; the phone header; the Changes list; subject notes and anchors; drawer single-editor; ⌘F; the rail; corner drag; ICS review and confirm; and the existing suites.
- **Runtime:** MotionScore after stages 2, 3 and 12; frame sampling for the rail (stage 8) and the Register sweep (keep ≤ 16.7 ms); an iOS Simulator pass at stage 12.

## 8. Handoff summary for Sonnet (read this first)

Build Cadence V2 in the 13 stages above (0–12), one per go-ahead, committing after each.

The headline:
- **Auto (sun) theme:** light by day and dark by night, using sun times computed on the device (location optional, opt-in, rounded). The surfaces' colours drift with the day inside each family, and the flip happens at sunrise and sunset with the existing circular reveal.
- **Hero instrument:** a full SVG ring that shows the 24 hours with night shaded, today's classes, the nearest exam's countdown and the real sun. It draws in once per session and then only moves with the clock.

Then the backlog:
- the one-row phone header and the Pulse thrash fix;
- moving and adding classes for a single day;
- a subject notes page with cross-PDF anchors;
- a notes drawer in PDF-only layout;
- ⌘F inside PDFs (and optionally ⌘K over PDF text);
- a thumbnail rail;
- four-corner photo alignment;
- ICS import;
- local photo reading.

Add no dependencies except `tesseract.js` in stage 11, and only if that stage isn't cut. Remove `@fontsource/instrument-serif`. Keep every constraint in §0, keep tests green, verify with real screenshots and MotionScore, and never claim something works without testing it.

Model: Sonnet 5.5, effort High. Opus review after stage 2, and optionally after stage 12. Run e2e, screenshots and MotionScore outside the sandbox (port binding, Chrome launch); MotionScore needs `PUPPETEER_EXECUTABLE_PATH` pointed at the installed Chrome.
