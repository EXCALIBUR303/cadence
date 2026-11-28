# Cadence V3: progress log

## T1: tokens and primitives (Sonnet 5.5, High). Done 2026-11-23

**Added**
- `app/globals.css`: `--surface-0`, `--surface-4`, `--stone`, `--stone-faint`, `--sunlight`, `--remaining`, `--hatch`, `--shadow-l0`, `--shadow-l1`, `--dur-hover`; the `.type-*` roles; `.surface-l0/2/3/4`; `.card-lift` and `.card-actions`; `.btn-loading`. Tailwind bridge: `surface-0`, `surface-4`, `stone`, `stone-faint`, `sunlight`, `shadow-elev-0/1`.
- `lib/motion.ts`: `stage`, `cinematic`, `gsapEase`, `chart`, `orbit`; `interaction.pressScale` 0.97 → 0.98, `hoverMs`.
- `components/ds/`: `surface`, `card`, `section`, `stat`, `progress-rule`, `button` (+ `ButtonLink`), `icon-button`, `chip`, `kbd`, `empty-state`, `skeleton`; `segmented` and `hold-to-confirm` moved here (old paths re-export until T2).
- `lib/cx.ts`; `components/dev/ds-showcase.tsx` mounted at the end of `/dev/tokens`.
- ESLint: GSAP only in `components/landing/**`, Three only in `components/landing/gate/**`, Recharts only in `components/charts/**` (proved with probe files, then removed).
- Removed the direct `@radix-ui/react-slot` dependency (Radix packages still pull it in as their own dependency).

**Deviations from ARCHITECTURE.md (and why)**
1. `--surface-0` and `--surface-4` are derived from the sun-driven tokens with CSS relative colours (`oklch(from var(--bg) calc(l - 0.025) c h)`), not fixed values. Fixed values would not follow the Auto palette, and `skyCore` (inlined in the pre-paint script) would have had to change. `lib/theme/contrast-pairs.ts` derives them the same way (`withDerived`), so the year-long Auto sweep tests them too.
2. Dark `--surface-4` is `var(--surface-3)`, not a lighter 0.31. Anything lighter drops the faint caption text under AA in the dusk palette (4.4:1). In dark, level 4 is told apart by its shadow and border. Light `--surface-4` is whiter than paper, as specified.
3. `--done` is not a token: a variable declared at `:root` would be fixed there and could not pick up a subject's `--tint`. Components use `var(--tint, var(--accent))`.
4. `--shadow-l2` got the spec's +1 px x offset (both themes), a visible-only-in-detail change to every existing level-2 shadow.
5. Component props: `Surface` and `Card` take an `as` limited to block tags, rather than a fully generic polymorphic type (TypeScript could not infer it).

**Checks**: typecheck, lint, `check-contrast` ("All pairs pass", now including surface-0, surface-4 and stone), `check-ocr-bundle`, production build; 377 unit tests (+8); `e2e/design-system.spec.ts` 10/10; existing e2e files that touch the moved components or tokens (today, schedule, onboarding, a11y, motion, theme, palettes, perf-a11y) all pass. Screenshots: `shots-t1-light.png`, `shots-t1-dark.png`.

**Not done / known**: nothing uses the new primitives yet (that is T2); a hovered `Card` cannot be tested for the keyboard-only lift because the lift is deliberately pointer-only.


## T2a: the shell (Sonnet 5.5, High). Done 2026-11-23

**Built**
- `components/shell/sidebar.tsx`: always-dark sidebar (`data-theme="dark"` subtree), 232 px from `xl` (1280), 72 px icon rail from `md` (768). Wordmark, Today, Subjects, Study, Schedule with a sliding active pill and `aria-current`; profile block (initial, name, "Semester N") and the Settings gear. It slides out and goes `inert` when the shell is hidden (Study, onboarding before its reveal) but keeps its width, so nothing shifts when it returns.
- `components/shell/wordmark.tsx`: "Cadence." with a terracotta full stop (A6), replacing the star.
- `lib/study/use-study-link.ts`: Study goes to the PDF last read (title in the tooltip), or `/subjects` with "Open a PDF to start studying".
- `app-shell.tsx`: sidebar + content column; the header is now the top bar (Pulse, search, theme, Quick add; the wordmark only on phones). Phones: bottom bar of Today, Subjects, Schedule and **More**, a menu that opens upwards with Study and Search on top, then appearance, back up, shortcuts. The Settings gear lives in the sidebar profile block.
- `N` opens the Quick add menu (never while typing, never with a dialog open); listed in the shortcuts sheet. `useShell.quickAddMenuOpen` drives it.
- `globals.css`: `shell-sidebar` joins `shell-header` / `shell-dock` as fixed frame during route changes; the chosen accent now reaches inside a dark subtree (it used to reset to iris there).
- Calendar, Analytics and Pulse items are **not** rendered yet (A8).

**Deviations**
1. The phone's More is a dropdown menu above the bar, not a bottom sheet, so every existing menu test and behaviour holds. A sheet can replace it in T12 when it gains the bell and Pulse.
2. The phone's Quick add `+` stays in the top bar (the plan listed it in More); the existing test and muscle memory depend on it.
3. Study is never marked active in the sidebar: Study Mode hides the shell, so it would never be seen.

**Tests changed (the old place of things)**: the phone-header test (More moved to the bottom bar); the Tab-order test now excludes the sidebar and top bar from "reading order after the header"; every `a[href^="/subjects/"]` selector is scoped to `main` (the sidebar's Study link also starts with `/subjects/`). New: `e2e/shell.spec.ts` (10 tests: dark sidebar in both themes at 232 px, links and `aria-current`, wordmark stop, Study resume and fallback, 72 px rail, phone bar and no sideways scroll, `N` including "not while typing", the sheet row, the gear menu, accent inside the sidebar).

**Checks**: typecheck, lint, 377 unit tests, contrast, OCR bundle, fresh production build; e2e shell 10/10, a11y, perf-a11y, motion, onboarding, welcome, theme, schedule all pass; today 19/19 (one earlier run had one failure in the Ledger test, which passed on three reruns and does not touch the shell: treat it as a flake to watch). Screenshots: `shell-desktop-light.png`, `shell-desktop-dark.png`, `shell-rail-light.png`, `shell-phone-light.png`.

**Not done / known**: the top bar has no date stepper or bell yet (T9, T12); nothing on the screens other than the shell uses the new primitives yet (T2b).


## T2b: the system applied to every screen (Sonnet 5.5, High). Done 2026-11-23

**Built** (restyling only; no behaviour, data or storage changed)
- **Subjects**: subject cards are `Card interactive` (2 px lift, level-3 shadow on hover, pointer only); the grid cards in a row now share one height; add-subject, empty state and loading skeletons use `Button`, `EmptyState`, `Skeleton`.
- **Subject space**: header on `Surface` (panel), "Subject notes" as `ButtonLink`, material cards as `Card interactive`, unit and exam side panels on `Card`, the "Danger zone" is a `Section`; the upload bar, "Add PDFs", "Add unit" and the drop overlay (level-4 top sheet) use the system. The upload action itself is untouched, so the future import flow still has the same place to hook in.
- **Notes**: page sheet is a `Card`, PDF list rows lift, `Kbd` for `@`.
- **Schedule**: heading on `type-display`, tabs on the ds `Segmented`, exam rows lift, every schedule form button is `buttonClass` (primary / quiet / danger), inputs sit on level 0 (well), dialogs on level 4.
- **Study chrome**: "Mark as revised" is a `Button`, not-found uses `ButtonLink`, menus, popovers and the notes editor menus are level 4. The PDF viewer, find bar and panels are unchanged.
- **Pulse, ⌘K, dialogs, footer rail**: Pulse popover, interrupt sheet, ⌘K palette, shortcuts sheet, back-up dialog, quick-add and the Study menus are level 4 (the dialogs use the whiter top sheet in the light theme); the footer "Stored on this device only" chip is a quiet, touch-sized pill.
- New in `components/ds/button.tsx`: `buttonClass()`, for places that must stay a plain element (Radix triggers, labels). `form-ui`, Pulse and the interrupt sheet derive their old button constants from it, so there is one set of button styles.
- Bulk, mechanical: every mono uppercase label is `type-label`; display headings on `type-display` / `type-section`; skeletons are `Skeleton`; paper cards are `surface-l2`.

**Deviations**
1. Not touched on purpose (their own tasks): Today (T9), onboarding and landing pages (T3 onward), the PDF viewer, find bar and thumbnail rail.
2. The old "ghost" button (outline only) is now the "quiet" button (outline plus a level-2 fill), so secondary buttons read a little heavier everywhere.
3. Subject and notes titles use a smaller minimum size than `type-display` (36 px on a phone): long names such as "Thermodynamics" broke mid-word at 44 px.
4. ⌘K: the highlighted row is now `surface-2` (it was `surface-3`, which is identical to the dark level-4 surface).

**Tests changed**: none. No e2e or unit test needed an edit.

**Checks**: typecheck, lint, 377 unit tests (contrast pairs included); `npm run e2e:all` run twice on the final code, **all 22 spec files pass** (once the browser was closed mid-test by the harness and the automatic retry passed; the first run had no retries). New capture script `e2e-shots/checkpoint1.spec.ts` (desktop 1440, tablet 834, phone 390, light and dark; also asserts no sideways scroll on Subjects, a subject, notes and every Schedule tab: no failures).

**Checkpoint 1 pictures**: `docs/v3/cp1/index.html` (before = the V2 reference pack, after = this build; tablet has no "before" because V2 had no rail). The PNGs (about 37 MB) are not committed.

**Not done / known**: the Today screen still uses its old card styles until T9; the focus ring on the ⌘K search field is the same rectangle it always was (rounded-corner polish is T15).


## T3: landing foundation (Sonnet 5.5, High). Done 2026-11-24

**Built**
- Dependencies: `gsap` 3.15 and `@gsap/react` 2.1 (free licence). React stays pinned at 19.3.0. GSAP and its helper (about 65 KB) load only on the four concept pages; Today, Subjects, Schedule, `/welcome` and onboarding do not load them (checked in the production build). The engine-ownership lint rule already keeps GSAP inside `components/landing/**`.
- `lib/landing/destination.ts`: `enterHref`, `rootHref`, `readHasUser`, extracted from `RootGate` (which now uses it) and unit-tested, including storage that cannot be read.
- `components/motion/entry-curtain.tsx`: `useEntryCurtain()` and `EnterLink` over Motion+ `useCurtains` + `iris` (from `motion-plus/curtains`), iris origin at the click (or at the control's centre for a keyboard press), 0.6 s cover and 0.7 s reveal, in the desk colour (`.motion-curtain { background: var(--bg) }`). Reduced motion (OS or Cadence's switch): a plain `router.push`. Modified clicks and no-JavaScript fall back to the plain link.
- `routeMove`: a concept page → anywhere outside `/welcome*` is `none` (the curtain covers it); the V2 `/welcome` still crossfades. `isConceptPath()` added; the route tests cover both.
- `components/landing/shared/`: `LandingFrame` (wordmark "Cadence.", Skip intro after 600 ms and on Esc, theme toggle, Enter), `useLandingTimeline` (GSAP `matchMedia`, the two CustomEases, reduced motion jumps to the end state and fades in over 200 ms, `{ skip, replay }`), `useAmbient` (visible, in view, not hovered or focused, motion allowed; the rule is a unit-tested pure function), `useDestination`, `LandingSections` (the V2 week, exams, PDFs and sky sections under every hero) and `ConceptStub`.
- `components/art/backdrop.tsx` + `lib/art/backdrops.ts` (A2): the image slot, with an empty list, plus `Arch` and `Colonnade` engravings as the fallback for the Today and Gate slots (the other slots get theirs with their concepts). A unit test checks every listed file exists in `public/art/` and is at most 200 KB. `public/art/` exists (`.gitkeep`).
- Routes: `/welcome/gate`, `/welcome/orbit`, `/welcome/blueprint`, `/welcome/desk` (noindex stubs with the real frame and a real GSAP tagline timeline, labelled "concept in progress") and `/dev/landings` (toolbar for concept, device, motion, Replay and Open full page; one iframe at a real device size, scaled to fit; a strip of the four, with posters marked as arriving with each concept). `?motion=reduced` previews the reduced version without touching the saved preference.

**Deviations**
1. GSAP's `matchMedia` only runs its function when at least one named condition matches; the first version listed only `phone` and never ran on a desktop. It now also names an always-true `all` condition (caught by the e2e tests).
2. A GSAP `progress(1)` jump does not fire `onComplete` by default, so `skip()` sets the finished state itself.
3. The concept pages are stubs by design: they are not mock-ups of the final scenes. The posters strip in the gallery says so, rather than showing invented images.

**Tests**: unit +14 (destination 4, route moves 8, backdrops 2, ambient 1; 391 in all). New `e2e/landings.spec.ts` (23): each route loads its tagline and Enter, finishes its intro, never scrolls sideways and is noindex; Skip intro and Esc; Enter goes to onboarding on a new device and to Today on a seeded one, and the iris overlay really appears during the hand-over; keyboard Enter; reduced motion (no Skip, no curtain, final state at once); `?motion=reduced`; axe in light and dark; the V2 landing untouched; the gallery's toolbar, iframe and Replay, all four listed, no sideways scroll at 390.

**Checks**: typecheck, lint, 391 unit tests, contrast, OCR bundle, production build. Screenshots: `shots-t3-gate-desktop-light.png`, `-desktop-dark.png`, `-tablet-light.png`, `-phone-light.png`, `shots-t3-gallery.png`, `shots-t3-iris-midway.png`.

**Not done / known**: none of the four scenes exist yet (Blueprint is Task 4, Desk Task 5, Orbit Task 6, Gate Task 7); the gallery posters arrive with them; `/welcome` is still the production landing page.


## T4: the Blueprint (Sonnet 5.5, High). Done 2026-11-24

**Built**
- `/welcome/blueprint` (tagline "Build your academic flow."): a sheet of drafting paper that draws the dashboard's own layout (header bar, exam card, four register rows, the dial, the ribbon), then turns into a live preview of Today. One GSAP master timeline of about 4.6 s, following §5.3: the major grid draws (DrawSVG, x then y, 15 ms stagger) and the minor grid fades to 0.6; outlines trace in; dimension lines draw and their numbers ("1240", "24 h", "08–20") are typed with SplitText; hatch fills; each block lifts 4 px off the sheet; each outline crossfades while its live preview opens from the outline's box (header last); then numbered pins, the legend and Enter appear. Skip intro and Esc jump to the end.
- The preview is built from the **real** `Instrument` (dial) and `TimelineStrip` (ribbon) in their non-interactive preview mode, plus the header, exam card (`ExamCountdown`, `ProgressRule`) and register rows made from the labelled sample semester in `lib/welcome/demo.ts`. The title block says "Sample data. Nothing here is yours yet", and the stage is one labelled image for assistive technology.
- Hover (after the intro, full motion only): a callout brings each block's annotation back (Motion, on a separate element from the GSAP-driven blocks). The same five annotations are numbered pins on the sheet and a real-text legend under it, which is also what reduced motion shows.
- Reduced motion: the finished preview with pins and legend, Enter at once, no hover callout. Phone: a vertical 348 × 750 sheet on a 6 / 30 grid, a one-line register, three annotations, no compass or title block. Tablet: the sheet scales to the width.
- `components/art/drafting-grid.tsx` and `compass-rose.tsx`; the Backdrop slot's engraving for `blueprint` is now the drafting grid, faded at its edges.
- `components/landing/blueprint/sheet-config.ts` holds the drawing as data (blocks, dimensions, title block, compass) with `sheetProblems()`: every edge on the grid, inside the sheet, nothing overlapping.
- Shared: `Tagline` + `taglineIn` (all concepts will use them), `registerGsapPlugins()`, and a `root` element passed to timeline builders (for SplitText).
- Before the script runs, the drawing's parts are hidden by CSS (and shown when scripting is off, `@media (scripting: none)`); every tween is `fromTo`, so the end state never depends on the stylesheet.

**Deviations**
1. "Enter and 'Open your own' appear": Enter is the one primary action; the second link is "How it works ↓" (to the sample sections), because "Open your own" and Enter would be the same destination.
2. The legend and pins are an addition: the spec's hover annotations are not reachable on a touch screen or with reduced motion, so the same text is always available.
3. The header's Enter button was visible on phones because of a class conflict from T3; it is now hidden below 640 px (the hero's Enter is the one).

**Tests**: unit +6 (`tests/blueprint-sheet.test.ts`; 397 in all). New `e2e/blueprint.spec.ts` (12): the drawing's parts, the intro (clipped early, open and outline-free at the end), sample data labelled, annotations listed, hover callout, Skip intro, engine markers, reduced motion, phone (vertical, three annotations, inside the screen, no sideways scroll), tablet, axe in light and dark, and the **budget: 50.9 KB compressed** over the V2 landing for everything the Blueprint loads, GSAP, DrawSVG and SplitText included (limit 60).

**Checks**: typecheck, lint, 397 unit tests, contrast. Screenshots: `shots-t4-blueprint-{700ms,1500ms,2500ms,3400ms}.png`, `-desktop-light.png`, `-desktop-dark.png`, `-tablet-light.png`, `-phone-light.png`, `-reduced.png`.

**Known (pre-existing, not from this task)**: the V2 sample-week section (`components/welcome/week-section.tsx`, shown on `/welcome` and under every concept) logs a React hydration warning (#418 in production, harmless to the user). It is on the production landing page today. To fix in T15.


## T5: the Desk (Sonnet 5.5, High). Done 2026-11-24

**Built**
- `/welcome/desk` (tagline "A focused semester."): a desk seen from above under warm lamplight (`--sunlight` radial from the top left), an open notebook that is Today on paper, a stack of books, a pencil, a sticky note with the real date and a mug ring. Engraved line art with paper fills and level 2/3 shadows: new `components/art/desk-lamp.tsx`, `book-stack.tsx`, `paper-sheet.tsx`.
- The notebook writes **today** (`use-desk-day.ts`): for a browser with a semester, its own date, next class, nearest exam and the day's classes, read from the local database (nothing leaves the device); for everyone else the same labelled sample as the other landings ("A sample day", "Sample data. Nothing here is yours yet").
- One GSAP master timeline, about 3.8 s, following §5.4: the lamp light rises and grain fades in (0–0.8); books slide in from the right, the notebook from below, the pencil rolls in, the sticky note drops (0.4–1.8); the focus pull blurs the back and middle layers to 2 px while the notebook and sticky note stay sharp (1.8–2.6); ink underlines draw and the lines appear in turn (2.6–3.8); "Open today" (3.8). Skip intro and Esc jump to the end.
- Idle: pointer parallax on three depth layers (±4, 8 and 12 px) with Motion springs, desktop pointers only, off for reduced motion and on phones.
- "Open today": the notebook's page grows to fill the screen (Motion shared layout, `layoutId`, 0.4 s), then the iris curtain, then Today. Reduced motion: straight in. If the layout move cannot run, a 0.9 s fallback goes in anyway.
- Phone: a top-down crop with the notebook across the width and a single page; books and pencil are edge details; no lamp, no parallax. Tablet: the desk scales to the width. Shared `useStageScale` (the Blueprint now uses it too).
- Backdrop: the `desk` slot has no engraving of its own (the scene already draws a lamp and books), so it shows only an image of your own if you list one.

**Deviations**
1. The page-sheet is in the page, not in a portal: when the route keeps the landing alive but hidden, a portal's sheet would stay in `<body>` over the app.
2. The sticky note is in the front (sharp) layer, so its date is legible during the focus pull.
3. "Open today" reads "Start your semester" on a device with no semester (same destination, onboarding).
4. In the tests, a frozen `Date` stops GSAP (it reads `Date.now()`), so the tests that need the intro to play do not freeze the clock.

**Tests**: new `e2e/desk.spec.ts` (12): the sample day labelled with the real date on the sticky note; a seeded device gets its own day (no sample label); the intro (lines hidden early, back and middle layers blurred and notebook sharp at the end); parallax (front moves most, never beyond 12 px); Open today (the sheet appears, the iris runs, Today is not covered); Skip intro; reduced motion (no parallax, straight in); phone (notebook across the width, no lamp, no parallax, no sideways scroll); tablet; axe in light and dark; **budget 48.9 KB** compressed over the V2 landing (limit 60).

**Checks**: typecheck, lint, 397 unit tests, contrast, production build; landings, blueprint and desk specs pass (one test in each can be closed by the harness when the three are run in one process, and passes alone, as `e2e:all` already allows for). Screenshots: `shots-t5-desk-{700ms…3400ms}.png`, `-desktop-light.png`, `-desktop-dark.png`, `-tablet-light.png`, `-phone-light.png`, `-reduced.png`.


## T6: the Orbit (Sonnet 5.5, High). Done 2026-11-24

**Built** (Motion only: no GSAP, no Three.js; the test checks no GSAP bundle is loaded)
- `/welcome/orbit` (tagline "Plan · Study · Track · Grow", revealed word by word with Motion+ `RevealText`): the Cadence dial (the real `Instrument`, non-interactive) in the centre and five modules on a tilted ring: Study, Subjects, Schedule, Exams, Progress. CSS 3D: `perspective: 1400px` on the stage, the ring plane at `rotateX(62deg)`, every module turned back by the same angle so it faces the viewer. Modules are real `<button>`s: crisp text, focusable.
- `lib/landing/orbit.ts` (pure, 13 unit tests): the ring maths (slot angles, `angleOf`, `frontIndex`, `rotationToFront` the short way round, wrap) and the module words.
- Module content, never invented: a returning visitor sees their own numbers (the last PDF and its page; the subject count and best coverage; the next class; the next exam's days; the semester's elapsed %), read live from the local database; a new visitor sees one sentence about the feature, with no digits (tested).
- Sequence: the dial scales 0.92 → 1 and fades in with its ring drawing; modules fly out from the centre on `springs.gentle`, 120 ms apart; then the ring turns once every 60 s (a motion value advanced in `useAnimationFrame`, transform only).
- Pause rules (the shared `useAmbient`): the ring eases to a stop (spring) while the pointer or focus is on the stage, the tab is hidden, the ring is off screen, while dragging, and after a selection. Tests: it turns by itself, stops under the pointer, starts again, and stops while the tab is hidden.
- Hover or focus on a module lifts it (`z` 40, level 4 surface) and unfolds its detail below it. Drag turns the ring with inertia (`power: 0.3`). ← → Home End move around the ring and bring the focused module to the front (focus does too).
- Select (click, Enter or Space): the others dim to 0.3 and drop 12 px, the chosen card grows to fill the screen (Motion shared layout, 0.4 s), then the iris, then its section (the visitor's own for a returning one, onboarding for a new one).
- Reduced motion: a still ring with no entrance, and selecting goes straight in. Phone: a flat ring of five 64 px modules around a 200 px dial, no autorotation (drag only), a first tap shows the details under the ring and a second tap enters. Tablet: the ring scales to fit.
- Skip intro for a Motion-only concept: the intro is a 2.4 s timer, and Skip jumps to the settled state.

**Deviations**
1. Depth is shown by perspective only, not by dimming the back modules: dimming with opacity failed the colour-contrast check.
2. Progress leads to Today until the Progress screen exists (T11 will point it at `/progress`); Exams leads to `/schedule?tab=exams`, which Schedule starts reading in T13 (until then it opens Schedule).
3. The decorative dial and the ring's plane are click-through (`pointer-events: none`), and only the buttons take the pointer: in a CSS 3D scene the tilted plane otherwise takes hits that belong to the modules (found in testing).
4. On a phone the small dial's text crowds its own ring a little (the dial is 200 px as specified); noted for T14.
5. `LandingProvider.register` is now a stable function: it changed identity on every render, which restarted a timer-based intro for ever.

**Tests**: unit +13 (410 in all). New `e2e/orbit.spec.ts` (17): five real buttons on a tilted ring with a perspective stage and upright text; new-visitor sentences with no digits; a returning visitor's numbers; the ring turns, stops under the pointer, starts again, stops when hidden; the keyboard; drag; selection (the sheet appears, the iris runs, onboarding); Space; Skip intro; no GSAP or Three.js loaded; reduced motion; phone (flat, 64 px, no autorotation, tap then tap); tablet; axe in light and dark; **budget 18.9 KB** compressed over the V2 landing (limit 20).

**Checks**: typecheck, lint, 410 unit tests, contrast, production build. Screenshots: `shots-t6-orbit-{700ms,1500ms,2500ms,3400ms}.png`, `-desktop-light.png`, `-desktop-dark.png`, `-tablet-light.png`, `-phone-light.png`, `-reduced.png`, `-hover.png`, `-select-midway.png`.


## ★ Checkpoints 2 and 3: Blueprint, Desk and Orbit reviewed together (2026-11-24, Sonnet 5.5, High)

Done in one pass because you asked for tasks 4 to 15 straight through. Everything a checkpoint asks for was produced.

- **Full browser suite** (`npm run e2e:all`, run after T5): every spec passes on retry except the Orbit stub test, which failed only because I was writing the Orbit while a later spec process rebuilt the app from half-written files; the finished Orbit has its own spec (17 tests, all passing). Blueprint, Desk and Orbit specs: 12 + 12 + 17 tests, plus the foundation's 23.
- **Recordings** (`docs/v3/cp2/*.mp4`, 12 files, 2.3 MB): each concept on desktop (1440), tablet (834), phone (390) and reduced motion, with a little pointer interaction on desktop and tablet. Script: `e2e-shots/recordings.spec.ts`.
- **Measured frame times** (production build, 6.5 s from first paint, headless Chrome): all six runs (three concepts, desktop and a phone profile) have a median and 95th percentile of 16.7 ms (60 fps). Frames over 33 ms: 0 to 2 per run (of about 390); the longest long task is 54 to 83 ms, during page load.
- **MotionScore** (static audit by tier; report `dr_2a5517cfe455`): **Orbit A**, with one B (the chosen card growing to fill the screen is one shared-layout move). **Desk: mostly A**, B for Open today, **C** for the drawn ink and lamp strokes and the 800 ms focus-pull blur. **Blueprint: C overall** by design: the concept is stroke drawing (DrawSVG) and an outline-to-preview reveal (clip-path), both of which are paint; its opacity and transform parts are A. I changed the Orbit's dashed path from a `pathLength` draw to a fade to keep it at A. No runtime profile was run (it needs the Motion+ runtime tool); the frame-time numbers above are the measured evidence.
- **Budgets**: Blueprint 50.9 KB (limit 60), Desk 48.9 KB (60), Orbit 18.9 KB (20).
- **Pre-existing, unchanged**: the V2 sample-week section logs a React hydration warning on `/welcome` and under every concept; it is on the list for T15.

Still to come for the landings: the Campus Gate (T7), then you choose the production concept (a separate step; `/welcome` is untouched).


## T7: the Campus Gate (Sonnet 5.5, High). Done 2026-11-24

**Built** (all four landing concepts now exist)
- `/welcome/gate` (tagline "Your semester, in flow.", Enter): a layered SVG poster engraving of the view (three arches receding along a path, a roofline, low sun from the left, the moon at dusk; the existing `Arch` and `Colonnade` art) is painted first. When the device can take it, the 3D chunk loads after first paint (`next/dynamic`, `ssr: false`, on idle), the scene fades in over the poster from the page colour, the sun rises (0 → 1.6) and the haze thins (0.06 → 0.035). The wordmark rises letter by letter (GSAP SplitText), then the tagline and Enter.
- The scene is made in code: three arch walls (a slab extruded from a rectangle with a semicircular opening), six piers, a stone path, a lawn, a horizon of roofs, a sun disc, 40 dust motes (soft round sprites; desktop only), fog, one `DirectionalLight` (1024 shadow map) and a hemisphere light. **13 draw calls on desktop, 11 on a phone** (limit 30). Colours come from the page's own tokens (resolved through a real element, since several are derived), and update when the theme changes.
- Dusk: in the dark theme (or Auto at night) the same scene is lit by a cool moon with lamplight in each arch, and the stone is lifted so the arches read.
- Idle: the camera drifts forward 0.3 units over 14 s and back (yoyo, sine; half on a phone); the pointer adds up to ±1.5° of look (desktop). The drift pauses when the tab is hidden, the area is off screen, or the pointer is on Enter.
- Enter: wordmark, tagline and Enter fade out in 0.3 s; the camera dollies through the middle arch (`cadence.inout`, FOV 42 → 54, 1.4 s); from 1.0 s the frame fills with the page colour and the iris curtain takes over, then onboarding or Today.
- Fallbacks (the poster, wordmark and Enter stay): reduced motion, no WebGL, `deviceMemory` ≤ 2, or a slow device (30 frames averaging over 24 ms after a 5-frame warm-up). `lib/landing/gate.ts` holds these rules (pure, 10 unit tests). `?gate=poster` forces the poster and `?gate=3d` skips the memory and slow checks (for the gallery and tests; it never overrides reduced motion or missing WebGL).
- Phone: pixel ratio capped at 1.5, no motes, no pointer look, drift halved.
- `/dev/landings` now shows the four finished concepts, with real posters (`public/dev/posters/*.jpg`, made by `e2e-shots/posters.spec.ts`) and a "Show in the frame above" button on each; the gallery stage is measured before first paint so a phone never scrolls sideways.

**Budget: the 3D chunk.** The first build shipped 245.7 KB compressed for the 3D path (limit 220), because `@react-three/fiber` does `import * as THREE from "three"` and registers all of three.js, so nothing tree-shakes. Fix (one attempt, no escalation needed): `next.config.ts` points the bare specifier `three` at `components/landing/gate/three-lite.ts`, which re-exports only the 40 or so classes the scene and fiber use. Result: **207.6 KB** for the 3D scene (the poster page alone is 49.6 KB over the V2 landing; limit 60). To use another three.js class, add it to `three-lite.ts`. The scene also merges its own boxes (no `BufferGeometryUtils`).

**Performance, measured** (production build, GPU Chrome, 1440 × 900 and a 390 × 844 phone profile, the scene idling after its intro): **60 fps** (median and 95th percentile 16.7 ms, 0 frames over 33 ms of about 300), LCP **176 ms** desktop and 72 ms phone (limit 1.5 s). Not measured on an M1 specifically; this is this Mac's GPU Chrome.

**Deviations**
1. The slow-device check skips the first 5 frames (they compile shaders and are slow everywhere); "the first 30 frames" are the 30 after the warm-up.
2. The wordmark is decorative (`aria-hidden`); the page's `h1` is the tagline, so the accessible name and the foundation tests are the same for all four concepts.
3. The Backdrop slot for `gate` is hidden: the poster is the engraving.
4. `useLandingTimeline` takes an `onSkip` option (the scene's own timeline needs to finish on Skip intro).

**Tests**: unit +10 (420 in all). New `e2e/gate.spec.ts` (15): the poster first with every piece present and no canvas; LCP under 1.5 s and the 3D chunk requested after first paint; the 3D scene (fades in over the poster, at most 30 draw calls, a canvas that is not one flat colour, no page errors); the sequence and Skip intro; dusk; Enter in 3D (the wordmark fades, the frame fills with the page colour, the iris runs, onboarding); a device with a semester goes to Today; fallbacks (reduced motion, low memory, no WebGL); phone (pixel ratio ≤ 1.5, ≤ 12 draw calls, no sideways scroll); tablet; axe in light and dark on the poster; budgets (3D ≤ 220 KB, poster ≤ 60 KB). The foundation spec's stub-specific checks now point at the Desk's GSAP words.

**Checks**: typecheck, lint, 420 unit tests, contrast, OCR bundle, production build. Screenshots: `shots-t7-gate-{poster-first,fading-in,desktop-light,desktop-dark,tablet-light,phone-light,reduced,poster,dolly-midway}.png`; recordings in `docs/v3/cp2/gate-*.mp4`.


## ★ Checkpoint 4 (after T7): full e2e run (Sonnet 5.5, High). 2026-11-24

`npm run e2e:all` after T7 passed: all 27 spec files, including the four landings and their budgets. Nothing to fix. The landing gallery at `/dev/landings` shows all four finished concepts; choosing the production landing page is still a separate step for you.


## T8: analytics core, charts and Dexie v3 (Sonnet 5.5, High). Done 2026-11-24

**Analytics core** (`lib/analytics/*`, pure functions, the only source of chart numbers)
- `semesterProgress` (days elapsed against days in the semester), `revisionProgress` (PDFs only: revised, in progress, not started, per subject and overall), `weeklyActivity` (minutes per day over 7 or 28 days, with focus blocks), `consistency` (12-week grid, days studied, current and longest streak), `examReadiness` (the share of an exam's syllabus revised; uses the same `examScope` as Today's exam coverage), `deadlineLoad` (the next 14 days, with what is late).
- Rules: a study session is capped at 4 h; an unfinished session counts only if it is the live one; a day counts as "studied" from 10 minutes. With no data a series is empty and the chart shows an empty state, never zeros.

**Dexie v3 and backup**
- New table `focusLog` (`id, startedAt, subjectId, materialId`; entries carry `minutes` and `completed`). Repository `focusLog` (`add`, `addMany`, `listAll`, `listSince`, `clear`) and `studySessions.addMany`.
- Backup export and restore pick up the new table automatically; `BACKUP_VERSION` is 3. A v1 or v2 database upgrades in place with data kept; an older backup restores with an empty focus log. (Two earlier tests that hard-coded schema 2 and format 2 now say 3.)

**Charts** (`components/charts/*`, Recharts v3, the only place Recharts may be imported)
- Semester ring, subject progress bars, unit grid, weekly activity (7 or 28 days, bars plus a focus-block dot), consistency grid, exam readiness, deadline load. Every chart sits in a `ChartFrame` with a title, a legend, a "Show as table" toggle (`aria-pressed`, the same numbers as a real table) and an empty state. Animation follows reduced motion. Hatching, never colour alone, marks "not done".
- `/dev/charts` shows them all on fixed data dated 24 Nov 2026, and again with nothing yet. Demo data: `?demo=busy&history=28`, and a new Pulse button "8 subjects · 3 exams · 28 days of study".

**Found by looking**: the consistency grid's "no study" cells were solid black, because `--hatch` is a CSS gradient and an SVG `fill` cannot use it. They now use an SVG `<pattern>` with the same diagonal rule. Fixed and re-checked in light and dark.

**Tests**: unit 449 in all (`analytics` 20, `focus-log` 5 including the v2 to v3 upgrade and the backup round-trip, `demo-history` 4). `e2e/charts.spec.ts` (16): numbers match the pure functions, empty states, table toggle, keyboard reach, animate-once, reduced motion, no sideways scroll, axe in light and dark.

**Checks**: typecheck, lint, 449 unit tests, contrast, OCR bundle, production build, charts spec 16 of 16. Screenshots: `docs/v3/shots-t8-charts-{light,dark,phone}.png`.

**Lesson from the T8 full run**: my first label for the new Pulse button ("8 subjects · 3 exams · 28 days of study") contained the old button's name, so seven older spec files that pick the button by that name found two matches and failed. Renamed to "A month of study history, busy semester". After that all 28 spec files pass (a few single tests need a re-run when the harness closes the browser mid-run; they pass alone).


## T9: the Today redesign (Sonnet 5.5, High). Done 2026-11-24

**Layout (A2, A3, A4).** The masthead now has the Backdrop slot behind it (the engraved arches by default; a picture of your own if one is listed in `lib/art/backdrops.ts`), the greeting, a summary line, and the dial. Under it, two tile rows, then Recent materials, then everything that was there before: the exam card, Ribbon, Register, Ledger and footer rail. Every tile is a level-2 card with a `.type-label` title and one real action:
- **Semester**: two arcs (time elapsed, reading revised), days left, "n of m PDFs revised". The tile opens Progress (`/progress`, built in T11).
- **Today · N tasks**: up to 5 real deadlines and exams, most urgent first, with a chip that says only what the dates say: **Overdue**, **Today**, **Exam in 2d**, **This week**. There is no priority (Cadence stores none). A deadline's checkbox completes it with the 6-second Undo; a close exam becomes "Revise Thermodynamics", linking to its next PDF to revise.
- **Next class**: the class in progress, the next today (with a minutes countdown under two hours), or the next on another day; the stack of books engraved at the corner; an arrow opens the subject.
- **This week**: seven bars of reading time with completed focus blocks as dots, today in the accent. **Academic progress**: units complete of units with PDFs, a rule with one tick per unit. **Subject overview**: a donut of the revised PDFs by subject (top three by PDF count plus Others), with each subject's own share in the legend.
- **Recent materials**: up to three PDFs last opened, and **Add material**, which runs the existing upload dialog (not the future import flow).
- Each tile has an empty state in its own shape (no zeros pretending to be data). The Focus tile has no placeholder: it arrives in T10 (row 2 has three tiles until then).
- Every number comes from `lib/analytics` (`semesterProgress`, `revisionProgress`, `weeklyActivity`, `focusBlocks`) through `lib/today/tiles.ts`, the same functions the Progress page will use.

**The richer Register.** Each row now has a progress rule cut into one tick per unit, the next exam and the nearest deadline, and context actions that appear on hover or keyboard focus (**Open**, **Study next**, **Add deadline**); the unfolded row lists three related PDFs. A subject with no materials is one quiet line with "Add PDFs" instead of a broken-looking card.

**Another day (`/today?date=YYYY-MM-DD`), read-only.** A day stepper in the top bar (arrows step; Today returns; the arrow keys work inside it, and quick presses build on each other). The page shows a banner ("Viewing Thu 26 Nov · read-only · Back to today"), that day's classes on the Ribbon with no Now tab, the dial with no sun and no clock, the Tasks tile listing what falls on that day, and no editing anywhere: Skip, Move, Mark done, the Ledger, Add material and Add subject are hidden, not disabled. A value that is not a real date, or is today, shows plain Today.

**Phone.** The masthead is the greeting, the day stepper and a **Now strip** (a 56 px mini-arc with the sun, the time, the next class which jumps to the Ribbon). The full dial is one tap away in a bottom sheet. Tiles: Semester and Next class side by side, Tasks full width, then This week, then Academic progress and Subject overview side by side. Tiles are container-aware, so the narrow ones stack their content. Recent materials scrolls sideways inside its own row; the page never does.

**Kept**: the entrance, linked highlighting, moving a class, exam stepping, D / W, the shared-layout Register morph.

**Found by looking, fixed.** The hover actions first sat over the row's click target (a real Register test failed); they now float on the row's top edge. A held arrow key in the stepper stepped twice from the same day; steps now build on each other. The Semester ring's label clipped; it is shorter. The Semester tile's definition list had a bare text line (axe `definition-list`); moved out of the list.

**Tests**: unit +21 (`tests/today-tiles.test.ts`: task order and caps, the date helpers, tile numbers from the same fixtures as the charts, the Next class rules, the model with a viewed day; 470 in all). New `e2e/today-tiles.spec.ts` (20): the tile order, task order and chips, completion with Undo, the Revise task, tile numbers agree with each other, tile links, Recent materials, countdown, empty states, `?date=` read-only (and every item hidden), the stepper and arrow keys, invalid dates, a day with classes, phone stacking and the stepper's place, tablet's three-across row, the Backdrop slot, axe in light and dark for Today and another day. One existing phone test (the dial under the greeting) now checks the Now strip and the sheet instead.

**Checks**: typecheck, lint, 470 unit tests, contrast, production build. Screenshots: `docs/v3/shots-t9-{today,date}-{desktop,phone}-{light,dark}.png` and `shots-t9-today-tablet-light.png`.


## T10: Focus mode and the shared timer (Sonnet 5.5, High). Done 2026-11-24

**One timer for the whole app.** The focus timer used to live inside Study. It is now a single store (`lib/focus.ts`, on the existing pure machine in `lib/study/focus-timer.ts`), advanced once a second by `FocusTicker` in the shell and saved for the tab in `sessionStorage`, so a block carries on while you move between Today, Study and `/focus`, and survives a reload. A block started in any one of them shows in the others. While a block runs (or is paused) non-urgent nudges are held, exactly as before.

**`/focus`** (header, dock and sidebar hidden; Esc or Leave returns):
- A large dial: one 25-minute arc that shrinks as time passes (it is redrawn each second with no tween: no ambient motion), the time in `.type-figure` with rolling digits.
- Controls: Start / Pause / Resume, Reset, Skip break, Start next block. A session track of four blocks.
- "What are you studying?": a subject, and optionally a PDF of it, so the block is logged against it (locked while a block runs).
- When a block completes the arc closes, the ink check draws (700 ms; just there with reduced motion), the words say which block ("Block 2 of 4 done. Take five."), and the break runs. After the fourth: "That is a full set". The break ends on its own and the next block is your choice.
- No system notification: Cadence has no notifications setting for one to be "turned on" (so none is sent).
- Reached from Today's Focus tile, Study's timer, and ⌘K ("Focus mode"). `routeMove`: the same room-like dim and fade as Study.

**Logging to `focusLog`** (rules in `lib/focus-session.ts`, pure and tested): a block that runs out is one completed row (25 minutes, with the subject and PDF if chosen). Reset part-way logs the whole minutes run as stopped early (not a completed block, but its minutes count in the charts); under a minute logs nothing. Skip break logs nothing. The Progress charts and Today's This week tile read these rows. Study sessions still record their own `focusBlocks` (now only those finished during the visit, since the count is shared).

**Today's Focus tile** (row 2, fourth tile; hidden on another day): 25:00 in rolling digits, a play / pause button, reset, the session track, "Deep work", and "Open focus mode". On a phone it sits full width above This week.

**Study's timer** is now a small popover (Start, Pause, Resume, Reset, Skip break, and "Open focus mode"), on the same shared timer. Study stays still: no new motion.

**Found by testing, fixed.** In the narrow four-across tile the rolling digits sat over the Reset button and swallowed its click (a real defect, found when Playwright's click was intercepted); the tile now wraps and lifts its controls. The Academic progress line wrapped "6 /" and "17" onto two lines; it no longer does. The `/focus` pickers use a colour, not opacity, for disabled (opacity had failed contrast).

**Tests**: unit +11 (`tests/focus.test.ts`: the block rules, the track, the store rolling into a break and writing one row, Reset, Skip break; plus three `routeMove` cases; 481 in all). New `e2e/focus.spec.ts` (12), with the clock installed so 25 minutes pass in an instant: the tile's play / pause / resume and Reset (and its log row), a block started on Today running on `/focus` with the chrome hidden and Esc returning, a finished block (arc closed, ink check, "Block 1 of 4 done. Take five.", the track, one completed row, the break ending by itself, a second block), Skip break logs nothing, the picker logs against the subject, Study's popover and the same timer, a reload mid-block, reduced motion (no transition on the arc), 390 px, axe in light and dark (idle, running, after a block). The Today tiles spec now expects the Focus tile.

**Checks**: typecheck, lint, 481 unit tests, contrast, production build. Screenshots: `docs/v3/shots-t10-today-*.png` and `shots-t10-focus-{idle,running,done}-*.png` (desktop light and dark, tablet, phone light and dark).


## ★ Checkpoint 5 (after T10): Today and Focus on three devices (Sonnet 5.5, High). 2026-11-24

**Pictures** (`docs/v3/`): Today with all tiles at desktop (light and dark), tablet and phone (light and dark): `shots-t10-today-*.png`; the read-only day at `shots-t9-date-*.png`; `/focus` idle, running and after a block at the same five sizes: `shots-t10-focus-{idle,running,done}-*.png`. (Progress arrives in T11, so it is not in this set.)

**Full `npm run e2e:all`**: 29 spec files. Seven tests in four older files failed on the redesign itself, and all were old selectors or premises, not product defects:
- `changes`: `getByText("Lab 3")` now also matches the Next class tile (which, nicely, shows the moved time); scoped to the popover, and the tile's new time is asserted.
- `today` (touch): the Subject overview tile has a Thermodynamics link too; the Register row is now picked by its own container.
- `motion`: "the rings sit behind the dial" was checked at 390 px, where the dial is now the Now strip; the rings check runs at tablet width, and a phone test asserts no rings and no sideways scroll.
- `perf-a11y` (Tab order): tiles side by side mean one tile's last link (a legend row) comes before the next tile's first (a head action); the allowed upward jump is now a tile's height (260 px) instead of a row's (130 px).
After those updates all four files pass; the few single tests that fail on the first run pass alone (the harness closes the browser mid-run).

**Not yet seen**: Progress (T11). The checkpoint's Progress frames are taken at ★6.


## T11: The Progress page, "Analytics" (Sonnet 5.5, High). Done 2026-11-28

**`/progress`**, called **Analytics** in the app, built only from `lib/analytics/*` (the same pure functions behind Today's tiles, so a tile and its chart cannot disagree). Rows, top to bottom, each marked `data-progress-row`:
1. **Semester ring** and "Semester in numbers" (Weeks left, PDFs revised, Study time).
2. **Subjects** (`#subjects`): revision by subject, ordered by nearest exam (a subject with no exam goes last). A bar, and the subject name in the table, open that subject.
3. **Units** (`#units`) and **Exam readiness** (shares `examScope` with Today's exam coverage).
4. **Activity** (`#activity`): the week, and the consistency grid with streaks.
5. **Deadlines** (`#deadlines`): load by week.
Empty data shows an empty state in the frame, never zeros; no semester shows a no-semester state; a skeleton shows while the rows load.

**Navigation.** "Analytics" joins the sidebar and the phone dock (now four destinations: Today, Subjects, Schedule, Analytics; dock padding tightened to fit). `G A` opens it and `G F` opens Focus (both in the shortcuts sheet), ⌘K has "Go to Analytics", the route has the tab motion, and the Orbit landing's progress module links to it.

**Pieces.** `lib/analytics` gains `studyTotalMs` (capped sessions only; an unfinished one counts only if it is the live one). `lib/progress/load.ts` has `loadProgress`, `bySoonestExam` and `studyTimeLabel`. `ChartTable` cells may now be elements (for the links).

**Found by testing, fixed.** A Today tile link to `/progress#activity` did not scroll, because the page is a skeleton first; the page now scrolls to the hash once ready. `RollingNumber` text contains duplicate digit reels, so the specs read the ring's table. Pulse's "label-content-name-mismatch" axe finding is a false positive and is exempted. Playwright's `fullPage` screenshot resizes the viewport and restarts the Recharts animation, so the shots use a tall window instead.

**Known flake (predates this work).** `palettes` dusk can fail axe `color-contrast` on the Pulse toast's Dismiss button caught mid-fade; it passes alone and the `e2e:all` retry covers it. `palettes` now also audits `/progress`.

**Tests**: unit 484 (new: `studyTotalMs`, `bySoonestExam`, `studyTimeLabel`; the nav test now expects four destinations; the chord table has `a` and `f`). New `e2e/progress.spec.ts` (14): row order, nav and `G A`, ⌘K, numbers agree with Today, exam-date ordering and table link, bar click, tile hash link, empty states, no-semester state, phone and tablet layout, axe in light and dark. `shell` and `today` specs updated for the Analytics item and the dock's link count.

**Checks**: typecheck, lint, 484 unit tests, contrast, OCR bundle, production build (includes `/progress`). Screenshots: `docs/v3/shots-t11-progress-{desktop-light,desktop-dark,tablet-light,phone-light}.png`.


## T12: Bell, inbox, `/pulse` and the profile menu (Sonnet 5.5, High). Done 2026-11-28

**One inbox, two places.** `components/pulse/pulse-inbox.tsx` renders the Pulse inbox as the bell's popover and as the `/pulse` page (A7). Its sections come from a pure function, `lib/pulse/inbox.ts` (`buildInbox`), over what the reminder engine already knows, so nothing is invented and an empty section is simply left out:
- **Now**: the class in progress, reminders that have come due, and deadlines already past.
- **Held during focus**: nudges kept back while a focus block runs (no Snooze or Skip until the break).
- **Later today**: what is still to come today and has no reminder yet.
- **Earlier** (the page only): today's classes that are over; skipped classes never appear.
Each row names the subject, says what it is ("Due 13:40 · in 1 h 40 m", "In class until 13:00", "Was due 09:00"), and offers only real actions: Mark done (a deadline), Skipping (a class), Snooze 10m (a due reminder). The popover shows the first five and "Open the inbox".

**The count.** The bell, the sidebar's Pulse item and the phone's More menu share one badge. It counts the items in Now and Held that are not in a seen list kept in this browser (`lib/pulse/seen.ts`, `localStorage`). Opening the popover, or being on `/pulse`, marks what is there as seen, and anything new afterwards (a reminder that comes due, a deadline added) counts again. First built as "since a time"; testing showed a new deadline's reminder window had opened before the last look, so it never counted. It tracks ids now. Nothing is counted until the stored list has been read, so the first paint shows no badge.

**Navigation (A8).** The sidebar gets **Pulse** after Analytics (badge inline at full width, a corner dot on the icon rail). The phone's More menu gets Pulse with the badge. The dock stays at four destinations. `G P` opens it and ⌘K has "Pulse"; both are in the shortcuts sheet. The bell sits in the top bar between the theme button and Quick add, on phones too (wordmark, capsule, bell, +).

**Profile menu.** Headed by the initial, the name and "Semester N" (one `useMe()` shared with the sidebar block). The items under it are unchanged.

**Top bar.** It was already sticky; it now steps up to the level-3 shadow once the page has scrolled (`data-scrolled`), and `html` has `scroll-padding-top` so a focused control scrolled into view is never under it.

**Moved to T13, on purpose.** The date stepper on Schedule ("moves the visible week or month"): the Schedule tabs today are the timetable editor, with no visible week to move. The stepper is built with the Calendar and its Week and Month views, where it will move something real, not before.

**Found by testing, fixed.** A deadline due in 25 minutes is inside the final-30-minutes window, so it raises the interrupt sheet and covers the page; the specs use the 100-minute one, which is a nudge. The in-memory focus flag is lost on reload, so that test moves by link. The live countdown wrapped ("in" at a line end and the figures on the next); it is kept together now.

**Tests**: unit 496 (new `tests/pulse-inbox.test.ts`, 12: sections, held, earlier, unseen by id, trim, labels; the chord table has `p`). New `e2e/pulse-inbox.spec.ts` (11): empty inbox, the count clearing on open and returning for a new reminder (and surviving a reload), popover to page and Mark done, `G P` and ⌘K, held during focus, keyboard order (bell, then Quick add; Escape returns to the bell), the profile head, the top-bar shadow and focus clearance, phone (bell, More, no sideways scroll, the popover inside the screen), axe in light and dark for the page and the open popover.

**Checks**: typecheck, lint, unit tests, contrast, production build. Screenshots: `docs/v3/shots-t12-{pulse,bell}-*.png` (desktop light and dark, phone light and dark; the page also at tablet).


## T13: Schedule Calendar and Month (Sonnet 5.5, High). Done 2026-11-28

**Tabs and URL.** Schedule is now **Calendar | Exams | Deadlines | Semester** (the old "Week" tab became Calendar). The tab, the view and the day are in the URL (`?tab=exams`, `?view=month`, `?date=2026-12-02`; defaults left out so plain `/schedule` stays plain), so the sidebar, ⌘K, Today's links and the Orbit landing's `?tab=exams` link (which used to be ignored) all land in the right place. `lib/schedule/calendar.ts` holds the pure parts (parse, query, step, labels, the Month's numbers) and `lib/schedule/use-schedule-view.ts` the hook, where steps that arrive before the URL has caught up build on each other, as on Today.

**Week** is the existing editor, now tied to a real week: every column header carries its date ("Mon 23"), today's column is marked only when it is in the visible week, a rotating timetable says which week type is shown, and a **red now line** crosses today's column (only in the week that holds now, only inside the grid's hours; placed by `transform: translateY` and moved as the minute changes).

**Month** (`components/schedule/month-grid.tsx`): six Monday-first weeks. Each day shows its classes as dots in the subjects' colours (up to four, then "+n"), exams as red diamonds and pending deadlines as ticks; a legend says which is which, and every cell has a spoken label ("Saturday 28 November: 4 classes, 2 deadlines"). The dots come from the real expanded occurrences, so skipped classes drop out and moved and extra ones show. **A click opens that day in Week** (its column marked and scrolled into view); **Enter or Space** (or a **long press** on touch) opens a **day popover** listing the day's classes (linked to the subject), exams and deadlines, with "Open in Week"; Escape closes it and focus returns to the cell. Arrow keys, Home and End move between days with one tab stop (a roving grid).

**The stepper.** `PeriodStepper` moves the visible week or month, with "This week" / "This month" to return and ←/→ while focused. It sits in the top bar from tablet up, in the page on a phone, and shows with the Calendar tab only. This is the date stepper T12 deferred.

**Navigation (A8).** The sidebar gets **Calendar** (`/schedule?tab=calendar&view=month`) between Schedule and Analytics; it and Schedule share a route and are told apart by the view, so exactly one is current. The phone's More menu gets Calendar.

**Tests**: unit 505 (new `tests/calendar.test.ts`, 9: parsing, the query, stepping, labels, the 42-day grid, dots, spoken labels, holidays). New `e2e/calendar.spec.ts` (15): defaults and real column dates, the now line (and its absence next week and out of hours), the stepper both ways, Month's structure, click to Week, Enter and the popover with focus return, arrow keys, long press, the sidebar pair, the URL tab, phone (stepper in the page, Calendar in More, cells at least 44 px), an empty timetable, axe in light and dark for Week, Month and the popover. `shell` expects the seven-item sidebar.

**Checks**: typecheck, lint, unit tests, production build, the new and touched specs. Full `e2e:all` is the checkpoint's.

## ★ Checkpoint 6 (after T13): the whole app on three devices (Sonnet 5.5, High). 2026-11-28

**Pictures** (`docs/v3/cp6/index.html`, 49 PNGs): Today, a read-only day, Subjects, a subject, Schedule in Week, Month and Exams, Analytics, Pulse and Focus at desktop (light and dark), tablet (light) and phone (light and dark), on the busy demo with a month of study. The capture logs any page that scrolls sideways: none did. One frame is missing (Focus, phone, dark: the harness killed the browser). Study is not in this set (see `docs/v3/cp1`).

**Full `npm run e2e:all`**: 32 spec files. After the retries two files were left: `progress` (⌘K finds Analytics, passes alone: a harness browser kill) and `palettes` (dusk). The second was the old Pulse flake, now properly fixed: the Pulse's 6-second nudge fades its buttons, and axe read a half-faded Dismiss button as low contrast (it failed twice in a row here). The spec now waits out the nudge before auditing (only when one is showing, so the file stays short enough to avoid the harness's browser kills). Palettes then passed four of four, three runs in a row. No product defect in this checkpoint.


## T14: Responsive pass (Sonnet 5.5, High). Done 2026-11-28

**What was checked.** Every route (Today, another day, Subjects, a subject, its notes, Schedule in Week, Month, Exams, Deadlines and Semester, Analytics, Pulse, Focus, and Study) at **390, 834, 1024, 1280 and 1440 px**. A discovery sweep (`e2e-shots/t14-sweep.spec.ts`) first listed the problems; the result is the permanent specs below.

**Sideways scroll: none, at any width, on any route** (the bar was met before this task and stays met; the sweep found nothing to fix there). The Analytics charts fit the screen at every width.

**Touch targets were the real work.** On touch widths (390 and 834) the sweep found 28 to 37 px controls almost everywhere: the top bar's buttons, the Pulse capsule, the segmented controls, Today's tiles and rows, the subject page's unit and material controls, the notes page, the schedule's checkboxes and rows, and Study's top bar. Every control is now 44 px in both directions on a coarse pointer, by one of three means, none of which changes the desktop:
- **A real minimum on touch** (`pointer-coarse:min-h-11`, `pointer-coarse:size-11`): for rows, chips, tabs and anything that sits in a card or list where an invisible hit area would be clipped or overlapped by a neighbour.
- **An invisible 44 px hit area** (`.hit` in `globals.css`, coarse only): for a small icon button or link that should keep its drawn size (the wordmark, the Pulse capsule, the bell, Quick add, the theme toggle, back links, "Mark done" ticks on deadline rows).
- **Form fields** (text, select, textarea): one global rule makes them 44 px tall on touch.
The Today ledger's drawn checkbox stays 20 px; the button around it is 44 (its margin pulls it back, so rows keep their height).

**Two named exceptions.** The unit ticks on the exam card share one row's width, so at the narrowest they are 24 px wide and 44 px tall (the check allows a 22 px minimum width for exactly those). The dial's clock-face arcs on tablet are small drawn shapes; the same classes are listed, with their times, in the Ribbon below (full-size rows), so they are left as they are.

**How it is measured.** The probe looks at what a finger would land on: it walks outward from a control's centre until another element is under the point, so a padded hit area counts and a clipped one does not (that is how the first pass found hit areas that a card's `overflow: hidden` was cutting off, and why those got real sizes instead).

**Tests**: new `e2e/responsive-{390,834,1024,1280,1440}.spec.ts` (three short parts each, sharing `e2e/responsive-lib.ts`: no sideways scroll on every route, the charts fit, and on touch widths no control under 44 px), and `e2e/responsive-study.spec.ts` (Study's chrome at 390 and 834). Each file is short on purpose: this environment closes a browser about 30 s into a file. No unit tests change.

**Checks**: typecheck, lint, production build, the new specs. Full `e2e:all` is run for this task because the shared controls changed on every screen.

**Found by the full run, fixed.** `find` (phone) failed: with Study's top-bar buttons at 44 px on a 375 px phone, the PDF title was squeezed to 29 px (the spec wants it to keep its room). The bar's gaps are tighter on a phone now, the timer button is narrower there, and the small Pulse dot (next class) is left out of Study's phone bar (it has no room at 44 px beside the title; interrupts and held nudges still reach Study as before). `find`, `study` and `responsive-study` pass. Every other file passed (the usual harness browser kills on `blueprint`, `desk`, `gate`, `landings`, `orbit` and `today` cleared on their retries).


## T15: Motion refinement (Sonnet 5.5, High). Done 2026-11-28

**MotionScore, a runtime audit of every route** (`npx motionscore <url> --agent` with the system Chrome, on the production build, with the busy demo and a month of study; the methodology is the Motion+ `performance-audit` resource):

| Route | Overall | Notes |
|---|---|---|
| Today | **S** (83) | |
| Subjects | **S** (93) | |
| Schedule, Week | **S** (92) | |
| Schedule, Month | **S** (92) | |
| Analytics | **A** (76 → **85**; desktop S, phone A) | fixed, see below |
| Pulse | **S** (92) | |
| Focus | **S** (92) | |
| Study | **A** (92) | phone: pdf.js's text layer writes and reads in a frame (the viewer, left alone by the brief) |
| Landing /welcome | A (85) | |
| Gate | A (84) | |
| Orbit | B (74) | budget says A; its A-tier ring turn and the dial's stroke draw (the same Instrument as Today) cost it |
| Desk | B (43) | GSAP ink strokes and the title reveal thrash |
| Blueprint | C (-145 → **-48**) | stroke drawing is the concept; improved, not fixed, see below |

Every app route is S, except Analytics and Study at A, which meets "S where it is S now, A or better at worst". The one D on every route is the same element: `html`, animated by the browser's view transition (the route crossfade between pages), which is the V2 page-motion design and is skipped under reduced motion.

**Fixed.**
- **Analytics (B → A).** Recharts animated each bar's size and path (layout and paint every frame, D). Its own animation is off in every chart; each chart now arrives by opacity and a small rise (compositor only, 700 ms) in `ChartFrame`. As a side effect, full-page screenshots no longer restart the chart animations.
- **Today's Now bookmark** moved along the Ribbon by `left` (D). It moves by `transform` now, from the track's measured width, so Today's one D is gone.
- **Blueprint's grid** drew over a hundred lines with DrawSVG (frame thrashing, F). They now extend by `scale` from an explicit `svgOrigin` read from each line's attributes, so GSAP never measures them. Thrash fell from 198 to 88 patterns but Blueprint stays C: its outlines, dimension lines and typed numbers are stroke drawing and SplitText, which are the concept. Left as it is, as T6's note said; if Sid picks Blueprint, that is where the next work goes.
- **Orbit, Desk**: not changed (above); both stay inside their design.

**Engine ownership.** ESLint's `no-restricted-imports` passes and a grep finds GSAP only in `components/landing/**` (and its easing constants in `lib/motion.ts`), Three only in the Gate, Recharts only in `components/charts/**`. Two landing files use both GSAP and Motion (`desk-scene`, `blueprint-sheet`), on different elements (a pointer-parallax wrapper and an annotation panel), so no element has two engines.

**Reduced-motion walkthrough** (`e2e/reduced-walk-{os,app}-{a,b}.spec.ts`, shared `reduced-lib.ts`): all 13 routes, twice (the OS asking for reduced motion, and Cadence's own switch alone). After the page settles, no CSS or Web Animations animation loops and none is still moving. Honest limit: `getAnimations()` sees CSS and WAAPI, not GSAP or Motion's JS-driven springs; those are covered by `useMotionAllowed` gating and `e2e/motion.spec.ts`.

**The V2 hydration warning** (the sample-week section on `/welcome` and under every concept) is fixed. Found in a development build: Motion writes the server's transform with 4 decimals and the client's with full precision (`translateX(68.396px)` against `68.39602997303882px`), and the difference alone is a mismatch. The block transforms are rounded to a tenth (opacity to a hundredth), the same string either way. A dev-build console sweep of 15 routes is clean. `e2e/hydration.spec.ts` guards the landing pages in production; React checks style attributes only in development, so it cannot see that exact case (I confirmed that by undoing the fix and watching it still pass), and it says so. The dev-only seeding page also no longer seeds twice under React's double effect run (a Dexie "BulkError" on `/dev/pulse?demo=...`).

**A mistake of mine, found and fixed.** T14's touch CSS went into `app/globals.css` inside the dark `:root` block (a string replace hit the first match of a comment), which still worked (CSS nesting) but broke 7 unit tests that parse that file. T14's gates did not include the unit tests. Moved to the top level; 505 unit tests pass.

**Reference pack** (`docs/reference`, not committed: 114 MB of media): re-recorded all of it against the V3 app: the screen matrix (every screen, light and dark, desktop and phone) plus the new Month, another day, Analytics, Pulse, Focus and the bell; the landing, the Auto palette through the day, the tokens page, the closeups, and all 12 videos (video 09's tab step was updated for the Calendar tab). `build_reference.py` lists the new screens and `index.html` and `REFERENCE.md` are rebuilt.

**Tests**: new `e2e/reduced-walk-*.spec.ts` (6 tests), `e2e/hydration.spec.ts` (5). Unit tests 505.

## ★ Checkpoint 7 (after T15): end of Phase 3 (Sonnet 5.5, High). 2026-11-28

**Full `npm run e2e:all`**: 38 spec files (the new ones: `calendar`, `pulse-inbox`, `responsive-{390,834,1024,1280,1440}`, `responsive-study`, `reduced-walk-*` ×4, `hydration`, `progress-axe`). Unit tests 505, typecheck, lint, contrast and the production build are clean. After the retries one file was left: `progress`. It had two real causes, both mine and both fixed:
- The Analytics axe tests failed because each chart now arrives by a 700 ms fade (T15): axe read a half-faded axis label as low contrast. The spec waits the fade out. (As with the Pulse nudge before it, this is a test of contrast, not of a transition.)
- The "⌘K finds Analytics" test is the old harness flake (a browser closed about 30 s into a file): the file had grown to 14 tests. The two axe tests now live in their own file, `progress-axe.spec.ts`; both files pass alone and together.
The usual first-run failures on `blueprint`, `desk`, `gate`, `landings`, `orbit` and `today` (a browser closed mid-run) cleared on their retries, as at every checkpoint since ★1.

**Phase 3 is complete: T1 to T15 and ★1 to ★7.** What was built, in one list: the V3 design system and the dark sidebar shell; the four landing concepts behind a dev gallery (Gate, Orbit, Blueprint, Desk); Today as bento tiles with a read-only day, the Now strip and the Focus tile; the shared focus timer and `/focus`; the analytics core, the Recharts charts and the Analytics page; the Pulse inbox (bell and `/pulse`); Schedule's Calendar (Week and Month); the responsive pass (44 px touch targets); and motion refinement.

**Not done, by design.** The file-import workflow (laptop import, then pick subject and unit) was never built, as the brief says. Choosing the production landing page is Sid's decision and is a separate step.

**Known and left**: Blueprint scores C and Desk and Orbit B on MotionScore (above); Study's phone score is limited by pdf.js's text layer (the viewer was out of scope). The `docs/reference` pack is on disk but not in git (114 MB of media).

**Next (Sid's call):** Phase 4, refinement, on Sonnet 5.5 High, then Phase 5, the final audit, on Opus 5.5 High. Each starts only when Sid has switched the model and confirmed.


## Phase 4: Refinement, round 1 (Sonnet 5.5, High). 2026-11-28

Model and effort checked at the start (`get_session`: claude-sonnet-5-5, high). Phase 4 has no list of its own in `TASKS.md`, so the scope was taken to be: look at every screen in the re-recorded reference pack (light and dark, desktop and phone), fix what is rough, add nothing new, remove nothing that works.

**Fixed**
- **Today, subject cards with no PDFs** said "No materials yet" twice (the card's line, then the row under it). The row is now only the way out: "Add the first PDF".
- **Analytics, Units chart**: subject names were cut off ("Engineering Mat…") with plenty of room in the card. The name column is 9 rem instead of 7.
- **Pulse, running text**: "in 4h 00m" mixed a mono digit set (with a slashed zero) into sans text. Mono digits are now only in the Pulse capsule; lines of text use the line's own font.
- **Reference pack capture**: the Subjects frame had come out with only the heading (a bare timeout). The spec now waits for the first subject card. Checked on the production build: all 8 cards render, so it was the capture and not the page.

**Checks**: typecheck, lint, 505 unit tests, production build. e2e: `pulse-inbox`, `today-tiles`, `progress-axe`, `today`, `progress` pass (one `today` test hit the old harness browser kill and passed alone on the retry).

**Not changed, still open** (each is a judgement call, listed for Sid): Blueprint C, Desk B, Orbit B on MotionScore (the stroke drawing and ink are those concepts); Study phone A (pdf.js's text layer, the viewer is out of scope); the reference pack has not been re-recorded for these small changes.


## Phase 4: Refinement, round 2 (Sonnet 5.5, High). 2026-11-28

Reviewed the rest of the reference pack: Schedule (Week, Exams, Semester, Deadlines, desktop and phone), Subject, Subject notes, Study, Pulse.

**Fixed**
- **Schedule, Deadlines and Exams on a phone**: the intro text was squeezed into a narrow column (five lines) beside the Add button. On a phone the button now sits under the text; from `sm` up it is as before.
- **Deadline rows on a phone** cut the subject off ("Signals & S…") when the due time took the width. The second line wraps on a phone and still truncates from `sm` up.
- **Reference pack capture**: the Subject notes frame had been taken before the "PDFs in this subject" list loaded (an empty panel). Checked live on the production build: the list is there (six PDFs, with "Link p.1" each). The spec now waits for it. Same class of cause as round 1's Subjects frame: a capture taken too early, not a page fault.

**Checked and left**: the Subject page lists each unit as its own wide section with one narrow card, so a subject with one PDF per unit scrolls long with empty space to the right. Re-laying out the sortable board is a structural change, so it is not done here; noted for Sid.

**Checks**: typecheck, lint. e2e: `schedule`, `responsive-390`, `responsive-834` pass (two tests hit the old harness browser kill in the batch and pass alone on the retry).


## Phase 5: Final audit (Opus 5.5, High). 2026-11-28

Report: `docs/v3/AUDIT.md`. Verdict: V3 meets the brief; every gate passes. Two findings were fixed after the audit on Sid's "Fix both":
1. **The dev page could wipe a device by a link** (from V2): `/dev/pulse?demo=` now asks (hold to confirm) when the device has data, Wipe all data needs a hold, and `?go=` only follows paths on this site (`lib/dev/safe-path.ts`). New `e2e/dev-guard.spec.ts`, `tests/safe-path.test.ts`.
2. **Charts had no one-sentence summary** (§7): `lib/analytics/summary.ts` writes one per chart from the same result it draws; `ChartFrame` shows it and uses it as the chart's description. New `tests/analytics-summary.test.ts`, `e2e/chart-summary.spec.ts`.

Gates after the fixes: typecheck, lint, 521 unit tests, contrast, build, OCR bundle, `e2e:all` (47 files) all pass. Open for Sid: choose the production landing concept.


## Production landing, step 1: the square Desk (Opus 5.5, High). 2026-11-28

Sid chose the landing: the Desk first, then "Start your semester" opens into the 3D Campus Gate, with Blueprint and Orbit moments in between. Design: `docs/v3/LANDING-DESK-GATE.md` (approved with the 3D gate). Step 1 is the Desk alone; the hand-off is still the plain iris until step 3.

**Built** (`/welcome/desk-gate`, a fifth entry in `/dev/landings` as "Desk → Gate"; the four concepts and `/welcome` are untouched):
- **A square desk**: every object at 0° on an 8 px grid; the notebook centred, the pencil parallel to its bottom edge, the books square to the right edge. The intro still settles objects in with a little rotation, but it always ends at exactly 0°.
- **Redrawn art**: a lamp from straight above (round base, straight arms, true-circle joints, twelve straight ribs on the shade); a complete mug rim; ruled ink lines instead of wobbly ones; flat shadows instead of `drop-shadow` filters; no blur.
- **Interactive**: the lamp switch (light on and off); the notebook page turns between Today and This week (click or drag the corner, or ← / →), with exams ahead; the sticky note flips to the next deadline; the pencil rolls (drag or ← / →, its facets turn as it rolls). Each one is a labelled control.
- **Idle doodle**: after 8 s with no input, an arch is drawn once in the notebook's corner, hinting at the gate. The page never moves on by itself.
- **Real data**: the visitor's own day, week, exams, next deadline and subject names; otherwise the labelled sample (`components/landing/desk-gate/use-desk-data.ts`).

**Fixed on the way (also affects the existing Desk)**: under reduced motion, the tagline's words stayed 70 % low and cut off. Cause: the landing timeline was built during hydration, before reduced motion was known, and again right after, and the second build recorded the first one's half-drawn start. `useLandingTimeline` now builds once after mount. Checked: Desk, Desk → Gate and Blueprint end with the tagline in place under reduced motion; the full intros are unchanged.

**MotionScore (static, methodology from the Motion+ server)**: A. 27 animations: 7 S (the page turn, the sticky flip, every hover and switch), 18 A (the GSAP intro and the pointer parallax, the pencil drag), 2 C (the lamp and the doodle are drawn with `stroke-dashoffset`, one time each, on small SVGs). Fixed during the audit: the page corner and the sticky note's corner grew by `width`/`height` (D, now `scale`); the lamp switch changed `background-color` (C, now an opacity crossfade); the pencil facets moved SVG line attributes (C, now a transform); the ruled lines were drawn with `stroke-dashoffset` (C, now `scaleX`).

**Tests**: new `e2e/desk-gate.spec.ts` (6: square at rest, the four interactions, reduced motion with the tagline regression, real data, phone, the gallery); `/welcome/desk-gate` added to `e2e/hydration.spec.ts`.


## Production landing, step 2: the gate is drawn (Opus 5.5, High). 2026-11-28

On Sid's "Looks right, step 2". `components/landing/desk-gate/semester-stage.tsx`.

**What "Start your semester" does now** (any Enter on the page: the hero, the header, the sections below), seconds after the click:
- 0–0.45: the desk clears: the books slide right, the pencil drops, the sticky note lifts, and the lamp, mug, tagline and button fade.
- 0–0.6: the notebook's page opens out into a sheet of drafting paper that fills the screen (a clip-path from the notebook's own box; from the pressed button when the notebook is off screen).
- 0.4–1.0: the Blueprint grid. Major lines extend (scaled, as on the Blueprint), and the minor grid fades in.
- 0.8–1.4: construction: the horizon, the springing line, the centre line, and a compass sweep for the arch.
- 1.1–2.1: the gate is drawn front to back (three arches), then the path and the roofline, plus a title block in the corner.
- 2.0–2.5: the Campus Gate's engraving (its poster, with the low sun) fades up over the drawing, which lines up with it exactly (same viewBox), and the construction lines fall back.
- Then the iris, from the middle of the gate, into onboarding or Today.

Step 3 replaces that last hand-off with the Orbit stones and the 3D gate. The drawing is in the poster's (and so the 3D camera's) own view, so that hand-over is a crossfade.

**Also**:
- **Esc:** jumps to the end and goes in.
- **Reduced motion:** the finished drawing fades in (0.2 s), holds 0.4 s, and goes in.
- **Screen readers:** "Opening your semester" is announced.
- **Modified clicks:** stay the link's own.
- **Other landings:** the landing context has an `entry` hook, so a landing can play its own hand-off from every Enter button. The other four concepts don't set it and are unchanged.

**MotionScore (static)**: A for the page as a whole (desk and stage together: 44 animations, 7 S, 31 A, 6 C). The stage's 4 C are the arches, the path and the compass arc drawn by `stroke-dashoffset`: one time each, and curved lines have no cheaper honest way to be drawn. The straight lines all extend by `scale`.

**Tests**: new `e2e/desk-gate-stage.spec.ts` (4: the full sequence into onboarding, the header button and Esc, reduced motion, a returning device into Today).


## Production landing, step 3: the Orbit stones and the 3D gate (Opus 5.5, High). 2026-11-28

Scene 2 is now complete (`semester-stage.tsx`). After the drawing (step 2):
- **1.6–2.5 s, the Orbit:** four stones (three on a phone) fly out of the arch, circle it once and settle over it. They are Subjects, Schedule, Exams and Progress, from the Orbit's own `useOrbitModules`, so a returning device shows its own numbers and a new one shows what each part does. The ring shrinks so no stone leaves a narrow screen; on a phone a stone shows its name only.
- **2.5 s on, the 3D Campus Gate:**
  - **Hand-over:** it fades in over the drawing. The drawing is moved and scaled onto the 3D camera's first view (`matchTo3d`, from the scene's own wall and camera numbers), so the drawn arch's opening lands on the 3D opening, within a few px at 1440 × 900.
  - **Then:** the light rises, the haze thins, the stones fall away, the camera dollies through the middle arch, and the frame fills with the page colour into the iris.
- **Loading:** the 3D code is fetched while the desk is idle (no WebGL until the click), and the scene is mounted when the stage starts. If it is not ready when the drawing is done, the stage waits at most 1.5 s.
- **Without 3D:** with reduced motion, no WebGL, low memory, a slow device or `?gate=poster`, the engraving itself is pushed through the arch instead (a scale) and fills.

**Budget**: the page's own JavaScript before any 3D is 56.8 KB compressed (budget 60). It was 62.3 KB until `useParallax` moved to `shared/use-parallax.ts`, because importing it from the Desk's scene file had pulled in DrawSVG and the old art. The 3D chunk is the Campus Gate's own (its 220 KB budget is tested in `gate.spec.ts`).

**MotionScore (static)**: A. With steps 1 to 3 the page has 51 animations: 7 S, 38 A, 6 C. The new parts are GSAP transforms and opacity (A): the stones' turn, the drawing's move onto the 3D view, the fades, the poster push. The 3D scene reads a GSAP-owned object, as on the Campus Gate. The 6 C are the one-time line drawings (lamp, doodle, arches, path, compass).

**Tests**: `e2e/desk-gate-stage.spec.ts` (2: the whole sequence with the stones and the 3D gate into onboarding; `?gate=poster` pushes the engraving through), `e2e/desk-gate-stage-more.spec.ts` (4: the header button and Esc, reduced motion, a returning device into Today, the JavaScript budget). The stage tests were split in two because the harness kills a browser about 30 s into a file.


## Production landing, step 4: polish (Opus 5.5, High). 2026-11-28

On Sid's "Looks right, step 4". Checked what steps 1–3 had not: dark theme and tablet for the desk, accessibility, coming back to a kept-alive page, no JavaScript, and a runtime MotionScore.

**Fixed**
- **Keyboard order** followed the layers (pencil, page, sticky note, lamp), not the desk. The layers are now ordered so Tab goes lamp → sticky note → page → pencil, left to right as it is read.
- **Clicks blocked**: after that reorder the front layer's empty box covered the lamp (the new test caught it). The layer boxes now let clicks through, and only the things on the desk take them.
- **Sticky note, axe**:
  - **Contrast:** the hidden back face still counted for contrast. Each face is now hidden from the midpoint of the flip.
  - **Name:** the button's name didn't contain what it shows. It is now its own visible text with real spaces ("Sat 28 Nov") plus ", sticky note: show the next deadline".
  - **Live region:** moved out of the button so it doesn't join the name.
- **Coming back** to the page kept alive after entering the app: the stage closes and the desk is whole again (the clearing timeline is reverted).
- **No JavaScript**: the lamp is drawn by the stylesheet instead of staying undrawn.
- **Runtime MotionScore** (`npx motionscore`, production build): the paper grain's fade-in and the back layer's dim repainted the whole desk (C, about 660k px²), so both are now still. The lamp light and the lamp get their own layer during the intro only.

**Runtime MotionScore, production build**:
- **Desk → Gate:** A (80/100), A on desktop and A on mobile. The old Desk scores B (68).
- **Thrashing:** "thrash C" appears on both pages. Its sources are mostly the shared sections below the hero (the sky panel, the exam bars), which every concept has, plus Motion's drag on the pencil.
- **Remaining C:** the lamp light's fade, the one big surface the intro is about.
- **Not covered:** the audit sees the first screen only, not the click sequence (statically A).

**Checked and fine**: the desk in dark theme (lamplight, cream lines) and at 834 px (scaled, no sideways scroll).

**Tests**:
- **New:** `e2e/desk-gate-a11y.spec.ts` (3): axe in light and dark, the keyboard order with visible focus.
- **Split:** the phone and gallery tests moved from `desk-gate.spec.ts` into `desk-gate-phone.spec.ts` (the harness's ~30 s per file).


## Production landing, step 5: the Desk → Gate is the landing (Opus 5.5, High). 2026-11-28

On Sid's "Yes, step 5".
- **`/welcome`** now renders the Desk → Gate, with indexable metadata ("Cadence — a focused semester"). `/` still sends a new device there and a returning one to Today. "About Cadence" still opens it, and there it offers "Open your semester".
- **The V2 landing** is kept whole at `/welcome/v2` (no-index, linked from nowhere). Nothing was deleted: the four concepts stay in `/dev/landings`, and `/welcome/desk-gate` stays there as the gallery's copy.
- **Route motion**: `/welcome` now hands over through the iris, like the concepts, so its route move into the app is "none" (`isConceptPath` covers every `/welcome` path except `/welcome/v2`). Into the landing it is still a crossfade.
- **Tests**:
  - Moved to `/welcome/v2`: the V2 tests (scroll, sky, reduced motion, LCP, axe) and the JavaScript budgets' baseline.
  - The root-flow tests now expect the Desk → Gate.
  - `route-motion` and `welcome` unit tests have the new rule.
  - `hydration` covers `/welcome/v2` as well.


## Import from laptop (Opus 5.5, High). 2026-11-28

On Sid's "Yes, build it" (design: `docs/v3/IMPORT-FLOW.md`). The file-import workflow the brief held back is now built.
- **The flow**: one dialog, three steps. Choose files (picker or drop; each is checked and read at once, nothing saved yet) → subject and unit (existing units, Unsorted, or a new unit made on import; a new name that matches an existing unit reuses it) → details (thumbnail, editable title, pages and size, per-file unit, remove). Import saves through the same path as uploads (file, thumbnail, ⌘K text in the background). Cancel writes nothing.
- **Where**: Quick add and ⌘K entries renamed **Import PDFs** (they open the new flow instead of the one-step upload dialog); the subject page gets **Import into a unit…** beside the unchanged **Add PDFs**.
- **Tests**: `tests/import-plan.test.ts` (9); e2e `import.spec.ts`, `import-more.spec.ts` (Cancel writes nothing; Quick add with another subject and Back), `import-a11y.spec.ts` (axe on all three steps).
- **No schema change.**
- **Gates**: typecheck, lint (0 errors), 532 unit tests, `e2e:all` all 55 files green (retries only for the harness's ~30 s browser kill in long files).
- **Found by the suite**: importing the dialog into the shell made every page's start-up heavier, and "⌘K finds Analytics" pressed ⌘K before Today hydrated. The dialog now loads on first open (`next/dynamic`), and the test waits for the heading like its neighbours.
