# Cadence V2 — Motion, landing page and background (addendum to PLAN_V2)

Decided 2026-11-21 (Opus). Read after `PLAN_V2.md`. Where the two disagree, this file wins.

## 1. What changed

1. **Nothing is cut.** Stages 7b (⌘K over PDF text), 8 (thumbnail rail), 9 (four-corner alignment), 10 (ICS import) and 11 (reading a photo) are all in scope, and each gets its own animation spec (§4). The PLAN_V2 §6 cut order only applies if a stage is technically blocked, and Sid decides.
2. **Transitions everywhere:** every route change, and every panel, sheet, bar and list that appears or leaves, animates. Each is finite, interruptible and at most 400 ms (§3).
3. **A landing page** at `/welcome` (§5).
4. **A background layer** of dots and rings (§6).
5. **The PDF search bar is visible**, not only ⌘F: a magnifier button in the Study top bar opens it.
6. **Who builds what:** see §8.

## 2. Libraries — still Motion + Motion+ only

Sid asked to bring in the JavaScript from the sites we studied. The effects are worth taking; the libraries are not, because two animation engines on one page fight over the same elements and double the bundle. Each one, considered:

| Library | Verdict | Why |
|---|---|---|
| **anime.js** (animejs.com) | No | What we liked there (staggered SVG drawing, timelines, "living instrument" dials) is `animate()`, `stagger()`, `pathLength` and `useScroll` in Motion, which we already ship. |
| **GSAP + ScrollTrigger** | No | Pinned scroll stories are `position: sticky` + `useScroll` + `useTransform`. Motion's scroll animations use the browser's ScrollTimeline where it exists, so they run off the main thread. |
| **Lenis** (smooth scroll, Porsche-style) | No | It hijacks native scrolling, which breaks keyboard paging, find-in-page and reduced motion. Native `scroll-behavior: smooth` is enough. |
| **three.js / WebGL** (Lusion-style) | No | Heavy GPU work on a study app that's open for hours, and laptops on battery. The landing page gets depth from SVG and layered transforms. |
| **Lottie** | No | Needs designer-made JSON files we don't have, and can't follow our theme tokens. |
| **Motion+ `Typewriter`** | Yes, landing only | One line in the landing hero (§5). Already licensed. |
| **Motion+ `AnimateNumber`, `splitText`, `useMagneticPull`** | Yes, already wrapped | `RollingNumber`, `RevealText`, `useMagnetic` in `components/motion/`. |
| **Motion `AnimateView` / React `<ViewTransition>`** | Yes | Route transitions and shared elements (§3). |

New dependencies from this addendum: **none.**

## 3. The motion system (build first, stage 3M)

Tokens live in `lib/motion.ts`. Keep `settle`, `press`, `ink` and `fade`, and add:

- `route`: 280 ms, `[0.16, 1, 0.3, 1]`. Old page fades to 0 and moves 6 px out; new page fades in from 8 px.
- `panel`: spring {400, 38}, used for sheets, the drawer, the thumbnail rail and the search bar.
- `scan`: linear, its length set by real OCR progress, never on a timer.

**Page transitions.** Use React `<ViewTransition>` on the `(app)` layout's content slot, which Next 16 supports.
- **Direction follows depth:** going deeper (Subjects → subject → Study) slides the new page in from the right; going back reverses it. Sideways moves between top-level tabs (Today / Subjects / Schedule) crossfade.
- **Shared elements:** the subject's colour chip and title keep a `view-transition-name`, so they fly from the card to the page header. This extends the existing row → page morph.
- **Entering Study Mode** has no slide: the page dims to the paper colour, like lights going down, then the PDF fades up. Leaving reverses it.
- **Reduced motion:** every route change is instant.

**Surfaces.**
- **Dialogs:** scale 0.97 → 1 with opacity.
- **Sheets and the drawer:** slide on their own axis.
- **Popovers:** grow from their trigger, using `transform-origin` from Radix's `--radix-popover-content-transform-origin`.
- **Lists:** arrive with the 40 ms stagger, capped at 8 items; anything past 8 appears together.
- **Exits:** run at 70% of the entrance duration.

**Rules added to `docs/MOTION.md`:**
- **9.** Every surface that appears or leaves animates. Finite, at most 400 ms, interruptible, transform/opacity/clip-path only.
- **10.** Parallax and scroll-linked motion are allowed on `/welcome` only. This lifts the "revisit for a landing page" item in Rejected.
- **11.** Rules 4 (Study Mode stays still) and 7 (Today has no loops) are unchanged.

## 4. Animation spec per feature

Each is built inside its own stage, by the same model as the feature.

**PDF search (stage 7).**
- **Opening:** the bar opens out of the magnifier button with a clip-path reveal from the icon's edge, so no layout shift. Focus lands in the field.
- **While searching:** a 2 px progress line runs under the bar while pages are extracted ("Searching p. 12 of 80"). The count "3 of 41" uses `RollingNumber`.
- **Highlights:** they fade in page by page as results arrive. The current match gets one ring that settles in (scale 1.15 → 1, 220 ms, played once). Enter / Shift+Enter scroll smoothly to the next match.
- **Closing:** Esc closes the bar back into the icon, and the highlights fade out.

**⌘K over PDF text (7b).**
- **Results:** PDF hits arrive as a group under "In your PDFs", each with a "p. 14" chip. They use the existing palette choreography.
- **Choosing a hit:** the row's title becomes a shared element that flies into the Study top bar. The page then opens on the hit, and the hit is highlighted with the same settle ring.

**Thumbnail rail (8).**
- **Opening:** the rail slides in from the left on `panel`, and the PDF shifts over with a transform rather than a reflow.
- **Thumbnails:** each one morphs from skeleton to image as it is generated.
- **Current page:** a single `layoutId` outline glides between thumbnails as you read.
- **Hover:** the thumbnail scales to 1.03. Only thumbnails do this, never text.

**Four-corner alignment (9).**
- **Entering aligning mode:** the four handles pop in from the photo's centre, staggered.
- **While dragging:**
  - the grid lines draw over the photo (`pathLength`);
  - a corner within 12 px of a grid intersection is pulled onto it magnetically, with a small press dip when it snaps.
- **Confirm:** the photo settles into its final shape with a spring. The four corners animate as motion values, and the homography is recomputed each frame, which is cheap: one 8×8 solve.

**Reading a photo — the signature moment (11).**
1. **Scan:** a soft scan line sweeps the aligned photo, and its position is the real OCR progress. "Reading… 64%" uses `RollingNumber`.
2. **Words found:** each recognised word draws a box (stroke `pathLength`).
3. **Into the table:** each box then flies into its row in the review table. The rows enter with the stagger and the boxes travel with a FLIP transform.
4. **Errors:** a missing language file shakes the button once (3 × 4 px) and shows the error text.

**ICS import (10).**
- **Drop zone:** its dashed border animates its dash offset only while a file is dragged over it, and stops on drop.
- **Parsing:** the dropped file's card flips into "Found 23 weekly events".
- **Review table:** rows cascade into the same review table that photo reading uses. Skipping a row draws a strike line through it.
- **Confirm:** each accepted row flies into its slot in the week editor (shared `view-transition-name` per slot), then the editor's normal state returns.

**Already planned (stages 1–6), unchanged:**
- **Theme swap:** the circle reveal at sunrise and sunset.
- **Hero dial:** draws itself once per session.
- **Drawer:** opens on `panel`.
- **Moves / extras:** the class lifts and drops into its new slot.

## 5. Landing page — "The colour of your sky" (stage 3L)

**Where it shows.**
- **Route:** `/welcome`, static and prerendered.
- **At `/`:** `RootGate` shows it when the device has no data. Returning students go straight to `/today`, as now.
- **Revisiting:** Settings gets an "About Cadence" link to it.

**The hook.** The page is painted in the Auto palette for the visitor's time of day right now: golden at 6 pm, deep blue at night. It is the same theme engine the app uses (stage 1), which is why this stage comes after stage 1.

**Sections**, top to bottom, with scroll-linked motion via `useScroll` on transform and opacity only:

1. **Hero.**
   - The 24-hour dial (stage 2's component, fed demo data) draws itself at full size.
   - The headline reveals word by word (`RevealText`): "Your semester, on one clock."
   - Below it, `Typewriter` writes one line once: "Classes, exams, PDFs and notes — offline, on this device."
   - A magnetic "Start your semester" button (`useMagnetic`).
2. **"Your week."** Sticky. Class blocks start scattered and assemble into the Ribbon as you scroll.
3. **"Your exams."** Exam countdowns roll down (`RollingNumber`) as each card scrolls in. The coverage bar's ticks fill.
4. **"Your PDFs."** A demo page with a search highlight sweeping to a match, and a note linking to that page.
5. **"Your sky."** Sticky. Scrolling scrubs the palette through 24 hours, dawn to night, with the dial's sun moving along. This is the most memorable moment, so it comes last.
6. **Close.**
   - "Everything stays on this device. No account."
   - The Start button again.
   - Start leads into onboarding with the route transition: the dial shrinks into the header wordmark position.

**Content rules.** No fake testimonials, no fake stats, no marquee.

**Reduced motion.** The sections are static images of their end state; Typewriter and RevealText show plain text.

**Checks.**
- MotionScore A on desktop and mobile.
- LCP ≤ 2.0 s on the prod build.
- axe clean in both themes.
- No sideways scroll at 375 / 768 / 1440 px.
- An e2e test checks that a seeded device skips `/welcome`.

## 6. Background layer — "dot grid and rings" (stage 3M)

**Choice: a fine dot lattice plus a few large thin rings.**
- Squares (graph paper) would fight the timetable and week-editor grid lines.
- Circles echo the dial.
- Dots read as texture, not content.

| Where | What |
|---|---|
| App shell (Today, Subjects, Schedule) | **Dots:**<br>- 1 px dots on a 24 px lattice, drawn with a CSS `radial-gradient` on `body`: no DOM, no JS.<br>- Colour `color-mix(--text 7%, transparent)`, following the Auto palette.<br>- Fades out under cards so text sits on clean surfaces.<br>**Rings:** two very faint rings behind the hero dial, centred on it. Static. |
| `/welcome` | Same dots on a `<canvas>`:<br>- Within about 120 px of the pointer, dots brighten and grow to 1.6 px.<br>- `requestAnimationFrame` runs only while the pointer moves and stops 300 ms after; no idle loop.<br>- Off for touch and reduced motion.<br>Rings slowly rotate with scroll, not with time. |
| Study Mode | Nothing. Paper colour only (rule 4). |

**Contrast.** The contrast test samples text on top of the dot layer, so it can never push a pair below AA.

## 7. Stage order (replaces PLAN_V2 §4 ordering)

| Order | Stage | Notes |
|---|---|---|
| 0 | Groundwork | as PLAN_V2 |
| 1 | Sun engine and Auto theme | as PLAN_V2 |
| 2 | Hero instrument | as PLAN_V2. Opus review checkpoint |
| 3 | Shell fixes | as PLAN_V2 |
| **3M** | Motion system, page transitions, background layer | new: §3, §6 |
| **3L** | Landing page | new: §5. Needs 1, 2 and 3M |
| 4–6 | Moves and extras, subject notes, drawer | as PLAN_V2, using §3 tokens |
| 7, 7b | PDF search bar, ⌘K over PDF text | §4 animations |
| 8 | Thumbnail rail | §4 |
| 9 | Four-corner alignment | §4 |
| 10 | ICS import | §4. Builds the shared review table |
| 11 | Reading a photo | §4. Reuses 10's table |
| 12 | Audit and polish | adds MotionScore on `/welcome` and a route-transition reduced-motion check |

## 8. Who builds what (models and effort)

Sid's rule: **all UI/UX, colour and dashboard work is Opus 5.5.** Sonnet 5.5 does reruns, checks and small debugging.

| Work | Model | Effort | Why |
|---|---|---|---|
| Stage 2 hero, 3M motion system, 3L landing, 11 photo reading | Opus 5.5 | **xhigh** | The hardest taste calls and the signature moments, where extra thinking shows. |
| Stages 1, 3, 4–10 and 12 | Opus 5.5 | **high** | UI work with clear specs above; high is enough. |
| Stage 0 (test infrastructure, no UI) | Sonnet 5.5 | medium | Pure plumbing. |
| After every Opus stage: run unit + e2e groups, lint, typecheck, MotionScore, regenerate the gallery; fix a failing selector or flaky wait | Sonnet 5.5 | medium | Mechanical, and cheaper. |
| Re-running a check with no change expected | Sonnet 5.5 | low | |
| Any failure Sonnet can't fix in two tries, or that needs a design change | back to Opus 5.5 | high | Sonnet stops and says so; it doesn't redesign. |

**Never use max:** for this work it costs much more for little gain.

**Loop per stage:**
1. Switch to Opus at the stage's effort and say "build stage N".
2. Opus builds it and commits.
3. Switch to Sonnet and say "check stage N".
4. Sonnet runs every check, fixes small issues, commits, and reports.
5. Sid says "continue".
