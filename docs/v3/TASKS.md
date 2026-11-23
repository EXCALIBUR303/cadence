# Cadence V3: implementation tasks (Phase 3)

**Model: Claude Sonnet 5.5. Effort: High.** Read `ARCHITECTURE.md` first (including **Amendment A** at its top); section numbers below refer to it. T1 is done (`PROGRESS.md`).

Before starting any task, confirm the model and effort (`get_session self`). If either is wrong, stop and tell Sid what to select. Never switch models, never use subagents on another model, and never start the next checkpoint without Sid's explicit approval. If a task needs a redesign or fails twice, stop and recommend switching to Opus 5.5 at High.

**Each task ends with:**
1. The quality gates in §7 passing.
2. Its own e2e files passing, run outside the sandbox.
3. A commit, with no attribution lines.
4. A short report: what's done, files changed, issues, and what's ready to look at.

At a ★ checkpoint, also run `npm run e2e:all`, refresh the screenshots that show the change, and **stop for approval**.

---

## Stage 1: Design system

### T1. Tokens and primitives (§1, §2.2, §4 `ds/`)
- **Tokens:** add the new tokens to `globals.css`, with matching pairs in `contrast-pairs.ts`. Add the `.type-*` classes and the motion tokens in `lib/motion.ts`.
- **Primitives:** build `components/ds/*`. Move `segmented` and `hold-to-confirm` into it, with re-exports left at the old paths.
- **Showcase:** extend `/dev/tokens` to show every primitive in every state, in both themes.
- **Lint:** add the scope rules (§2.1).
- **Dependencies:** remove `@radix-ui/react-slot`.
- **Tests:** unit tests for the new contrast pairs; e2e covering `/dev/tokens` rendering and axe in light and dark.

### T2a. The shell: sidebar, top bar, phone dock (§6.1; A1, A6, A8)
- **Desktop:** a dark sidebar (`data-theme="dark"` subtree), 232 px. Wordmark "Cadence." with the period in `--accent-terracotta`. Nav items Today, Subjects, Study (resume, or `/subjects`), Schedule, with the sliding active pill and `aria-current`. Profile block with a gear that opens the existing settings menu (renamed Profile menu).
- **A8:** Calendar, Analytics and Pulse items are **not rendered yet**; they arrive with T13, T11 and T12.
- **Top bar:** Pulse capsule (moved, unchanged), search button (⌘K hint), Quick add (the existing menu) with the new `N` shortcut (added to the shortcuts sheet). The date stepper and the bell come later (T9, T12).
- **Tablet:** the 72 px icon rail.
- **Phone:** top bar plus a dock of Today, Subjects, Schedule and More. The More sheet holds Study, Search, Quick add and Settings.
- **Route changes:** the sidebar is the fixed frame (`shell-sidebar` view-transition name, as `shell-header` is today).
- **Tests:** update every e2e test that finds navigation by its old place. Keep role and name selectors; use `.first()` / `.last()` only where the sidebar and dock both exist. Add an e2e for sidebar navigation, the Study resume link, the More sheet on a phone, and the `N` shortcut.

### T2b. Apply the system everywhere (§6.4–6.7 restyling only, no new features)
- Move Subjects, Subject space, Notes, Schedule (current tabs), Study chrome, Pulse, ⌘K, dialogs and the footer rail onto `Surface` / `Card` / `Button` / `Section`.
- Add hover lift and press feedback per §1.5.
- No behaviour changes: every existing e2e test must still pass unchanged, apart from screenshot-style assertions that check exact classes.

**★ Checkpoint 1:** before / after screenshots of every screen (use the `docs/reference` matrix spec), desktop, tablet and phone, so the new shell is reviewed on all three.

---

## Stage 2: Landing pages

### T3. Landing foundation (§2.4, §3, §5.5)
- **Dependencies:** add `gsap` and `@gsap/react`.
- **Foundation:** build `lib/landing/destination.ts` (extracted from `RootGate`, with unit tests), `components/motion/entry-curtain.tsx` (Motion+ `useCurtains`; read the docs with the Motion MCP first), and `components/landing/shared/*`.
- **Image slot (A2):** `components/art/backdrop.tsx` + `lib/art/backdrops.ts` (empty list; engraving fallback). A unit test checks every listed file exists in `public/art/`.
- **Routes:** add `routeMove` for `welcome/*`, plus `/dev/landings` with the toolbar and the iframe.
- **Placeholders:** stub pages for the four routes using `LandingFrame`.
- **Tests:** e2e for each route loading, Skip intro, Enter going to `/onboarding` for a fresh device and `/today` for a seeded one, and reduced motion.

### T4. The Blueprint (§5.3)
- Add the `art/drafting-grid` and `compass-rose` line art, the timeline, and the preview mode of the Today components (sample data labelled).
- Build the phone layout and the reduced-motion end state.

### T5. The Desk (§5.4)
- Add the `art/book-stack`, `desk-lamp` and `paper-sheet` line art, the timeline, and pointer parallax.
- The notebook shows real data when there is any, or sample data labelled as such.
- Build the `layoutId` → curtain → Today hand-off.

**★ Checkpoint 2:** recordings of Blueprint and Desk on desktop, tablet and phone, plus the reduced-motion versions. MotionScore for both.

### T6. The Orbit (§5.2)
- Motion only, using CSS 3D.
- Build the ring maths (pure and unit-tested), module data from the real repositories, rotation, pause, drag with inertia, the keyboard ring, selection, and the morph → curtain → route.
- Build the phone flat ring.

**★ Checkpoint 3:** recordings and MotionScore.

### T7. The Campus Gate (§5.1)
- **Dependencies:** add `three` and `@react-three/fiber`.
- **Build:**
  - The poster engraving first, then the scene (made in code).
  - Lighting and haze, and the dusk variant for the dark theme.
  - The timeline, camera drift, dolly through the arch, and the curtain hand-off.
  - The slow-device fallback.
- **Measure:** bundle size and frame rate.
- **Escalate:** if the scene misses its budget after two attempts, stop and recommend Opus.

**★ Checkpoint 4:** all four concepts in `/dev/landings`. Sid chooses the production concept, which is a separate follow-up and not part of this task.

---

## Stage 3: Dashboard, data and focus

### T8. Analytics core (§4.1, §4.2)
- Write the `lib/analytics/*` functions with thorough unit tests.
- **Schema:** Dexie v3 `focusLog`, the migration test, and backup and restore support for the new table.
- **Demo data:** the 28-day demo history option in `lib/dev/demo.ts`.
- **Dependencies:** add `recharts`.
- **Charts:** build `components/charts/*` with `ChartFrame` (empty states, table view, tooltips, keyboard).
- **Tests:** e2e checks that the values on a dev chart page match the functions.

### T9. Today redesign (§6.2; A3, A4)
- **Layout:** the masthead with `<Backdrop slot="today">`, then the three tile rows: Semester, Today's tasks (urgency-sorted, real deadlines and exams, a checkbox that completes with Undo), Next class; This week, Academic progress, Subject overview, with no placeholder for Focus (the Focus tile arrives in T10; until then row 2 has three tiles); then Recent materials with Add material (the existing upload action).
- **Then:** the exam card, Ribbon, the richer Register with context actions, the Ledger and the footer rail.
- **Date stepper** in the top bar and `?date=` read-only mode (banner, Ribbon without Now, dial without sun, editing hidden, Tasks for that day).
- **Phone:** the Now strip and the dial sheet.
- **Keep:** every existing Today behaviour (entrance, linked highlighting, moving a class, exam stepping, D / W).
- **Tests:** the infinite-animations check stays at 0. e2e for `?date=`, task sorting and completion, tile values against `lib/analytics`, and empty states.

### T10. Focus mode (§6.5)
- Build `/focus`, the focus dial, the session track, Reset, and the subject or PDF picker.
- On completion: the ink check, the message, and logging to `focusLog`.
- In Study, the timer popover gets Reset and "Open focus mode".
- **Today's Focus tile** (§6.2): play / pause / reset in place on the shared timer, the session track, and "Open focus mode".
- `routeMove` for `/focus`.
- **Tests:** e2e for start, pause, reset, completion with a fixed clock, and the log row written.

**★ Checkpoint 5:** Today, Progress (if done by then) and Focus, on desktop, tablet and phone.

### T11. Progress page (§6.3)
- Build `/progress` with all charts, the sidebar's **Analytics** item and its dock item (A8), and the ⌘K groups.
- **Tests:** axe in light, dark and two Auto palettes, plus a no-overflow check on phones.

---

## Stage 4: Navigation, Schedule, responsiveness, motion

### T12. Bell, inbox, `/pulse`, profile menu (§6.1, §6.7; A7, A8)
- **Inbox:** the bell with its unseen count in the top bar, and `pulse-inbox.tsx`, which renders both the bell's popover and the `/pulse` page.
- **Navigation:** the sidebar's **Pulse** item with its badge, and Pulse in the phone's More sheet.
- **Profile menu:** its contents, headed by name and semester.
- **Date stepper on Schedule** (moves the visible week or month).
- **Sticky top bar:** level 3 after scroll; the focus ring is never hidden under it.
- **Tests:** e2e for the bell, the inbox page, and keyboard order.

### T13. Schedule Calendar and Month (§6.6)
- Build the Calendar tab (Week | Month), `?tab=calendar&view=month`, the now line, the month grid, the day popover, and click-through to Week.
- Add the sidebar's **Calendar** item and Calendar in the phone's More sheet (A8).
- Update the e2e tests that use the old tab name.

**★ Checkpoint 6:** the whole app on all three devices.

### T14. Responsive pass (§1.6)
- Check every route at 390, 834, 1024, 1280 and 1440: no horizontal overflow, touch targets at least 44 px on coarse pointers, and charts readable.
- Phone PDF and Study improvements are limited to chrome and layout (no viewer rewrite).

### T15. Motion refinement
- Run MotionScore on every route and fix anything below the target.
- Check the engine-ownership rule across the code.
- Run the reduced-motion walkthrough on every route.
- Re-record the reference pack (`e2e-shots/reference.spec.ts`, extended to the new routes).

**★ Checkpoint 7:** end of Phase 3. Then Phase 4 (refinement, Sonnet), then Phase 5 (final audit, Opus).
