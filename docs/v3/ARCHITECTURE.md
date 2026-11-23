# Cadence V3: design architecture

Phase 2 output. Written by Claude Opus 5.5 at High effort, 2026-11-23. Phase 1 (the audit) was approved with all seven recommendations. Implementation follows `TASKS.md` and runs on Claude Sonnet 5.5 at High effort.

**Precedence.** This file wins over `docs/MOTION.md`, `docs/redesign/*` and `PLAN_V2*` where they disagree. Where it says nothing, the V2 documents still hold. `docs/reference/` is the picture of V2 as it was built, and the "before" for every comparison.

## Amendment A: Sid's reference image (2026-11-23, Opus 5.5 High; approved "do what you want")

Sid shared a reference board: a dark sidebar beside an ivory page, a bento Today, photographic arches, and landing taglines. The changes are below. They are already written into §0, §3, §4 and §6, and those sections win over anything older here.

| # | Change | Where |
|---|---|---|
| A1 | **Left sidebar navigation** on desktop (always dark brown, beside the page in either theme), an icon rail on tablet, and a phone dock with a "More" sheet. The header becomes a **top bar** inside the content column. | §3, §6.1 |
| A2 | **Optional image slots** (`Backdrop`): engraved art by default, plus any image Sid drops into `public/art/` (light and dark variants). Behind the Today masthead and each landing page's hero. Nothing is generated or downloaded by Claude. | §4, §6.2, §5 |
| A3 | **Today's tasks are real deadlines and exams sorted by urgency**, labelled Overdue, Today, This week or "Exam in Nd". There is no High/Medium, because Cadence stores no priority, and adding one would need a schema change and your approval. | §6.2 |
| A4 | **Today becomes tiles (bento)**: Semester, Today's tasks, Next class; then This week, Academic progress, Subject overview, Focus; then Recent materials. The Ribbon, Register and Ledger follow, as before. | §6.2 |
| A5 | **Landing taglines**: Gate "Your semester, in flow." · Orbit "Plan · Study · Track · Grow" · Blueprint "Build your academic flow." · Desk "A focused semester." | §5 |
| A6 | **Wordmark** "Cadence." with the period in `--accent-terracotta` (replaces "Cadence ✦"), everywhere the wordmark appears. | §6.1 |
| A7 | **A `/pulse` page** (the inbox as a page, for the sidebar's Pulse item). The bell still opens the same inbox as a popover. | §3, §6.7 |
| A8 | **A navigation item appears only once its destination exists** (Analytics after T11, Pulse after T12, Calendar after T13), so no item ever leads nowhere. | §6.1, TASKS |

Out of scope, unchanged: the file import and organising flow on the board (the future workflow), Lottie, and tilt on in-app cards (tilt stays on the landing pages only).

---

## 0. Decisions carried in from Phase 1

1. **Imagery.** Engraved line art (SVG, `currentColor`), plus one 3D scene built in code for Campus Gate. No photographs and no downloaded models.
2. **Rule changes.**
   - GSAP, Three.js and ambient loops are allowed on the four landing routes only.
   - One curtain transition (Motion+ `useCurtains`, iris) is allowed when going from a landing page into the app.
   - Cards in the app may lift on hover, by at most 2 px.
   - Unchanged: Today never loops, Study stays still, surfaces take at most 400 ms, every animation has a reduced-motion path, and MotionScore stays A or better on app routes.
3. **Notifications.** The top bar gets a bell, and it opens the Pulse as an inbox (popover); the sidebar's Pulse item opens the same inbox as a page, `/pulse` (A7). The Pulse capsule stays as the live "now / next" status.
4. **Calendar.** A Month view inside Schedule, under one **Calendar** tab (Week | Month).
5. **Today on other days.** `/today?date=YYYY-MM-DD` shows another day read-only. Editing stays on the real today.
6. **Analytics.** Tiles on Today (A4), plus the full `/progress` page, labelled **Analytics** in the navigation.
7. **Cleanup.** Remove `@radix-ui/react-slot`.

The future file-import flow (import from the laptop, pick the subject and unit, edit the details) is **not** in scope. The layouts only keep room for it (§6.4).

---

## 1. Design tokens

All tokens live in `app/globals.css` (CSS) and `lib/motion.ts` (motion). Keep the `--name: oklch(...)` declaration format, because `scripts/check-contrast.mjs` parses it. Every new token that text can sit on, or that text is drawn in, is added to `lib/theme/contrast-pairs.ts` in the same change.

### 1.1 Colour (keep everything that exists, add these)

| Token | Light (Parchment) | Dark (Lamplight) | Role |
|---|---|---|---|
| `--surface-0` | `oklch(0.955 0.016 78)` | `oklch(0.15 0.012 60)` | the well under the desk (tab bars, sunken trays, chart plots) |
| `--surface-4` | `oklch(0.995 0.004 85)` | `oklch(0.31 0.014 60)` | the top sheet (popovers on cards, the focus-mode card) |
| `--stone` | `color-mix(in oklab, var(--text) 55%, var(--bg))` | same formula | engraving strokes, architectural line art |
| `--stone-faint` | `color-mix(in oklab, var(--text) 18%, var(--bg))` | same | hatching, the blueprint grid |
| `--sunlight` | `oklch(0.86 0.09 75)` | `oklch(0.72 0.11 60)` | warm light in landing scenes and the Desk lamp; **decorative only, never behind text** |
| `--done` | `var(--tint, var(--accent))` | same | the completed part of any chart (the subject pigment when there is one) |
| `--remaining` | `color-mix(in oklab, var(--text) 12%, transparent)` | `… 16% …` | the remaining part: always paired with the `--hatch` pattern, never colour alone |
| `--hatch` | `repeating-linear-gradient(135deg, var(--remaining) 0 1px, transparent 1px 5px)` | same | the "not yet" pattern in charts and progress rules |

The pigments (`--subject-1..10`), accents, urgency colours and Auto palette (`lib/theme/sky-*`) stay exactly as they are. Charts never introduce new hues: a series is either a subject pigment, `--accent`, `--urgency-near` or `--urgency-now`, or `--text-faint`.

### 1.2 Surfaces and elevation (light comes from a window, top left)

Five levels. A higher level is lighter (dark theme) or whiter (light theme), and has a longer, softer shadow offset down and slightly right.

| Level | Surface | Shadow (light) | Shadow (dark) | Used for |
|---|---|---|---|---|
| 0 well | `--surface-0` | inset `0 1px 2px oklch(0.4 0.03 60 / .08)` | inset `0 1px 2px rgb(0 0 0 / .4)` | plots, tab tracks, trays |
| 1 desk | `--bg` | none | none | the page |
| 2 paper | `--surface-1` | `--shadow-l1`: `0 1px 0 oklch(1 0 0/.7) inset, 0 1px 1px oklch(.4 .03 60/.05), 1px 4px 10px -6px oklch(.4 .04 60/.18)` | `0 1px 0 oklch(1 0 0/.03) inset, 1px 6px 14px -8px rgb(0 0 0/.5)` | cards, the ledger, the overview band |
| 3 lifted | `--surface-1` | `--shadow-l2` (exists), with x +1 px | `--shadow-l2` (exists) | hovered or dragged cards, sticky header |
| 4 floating | `--surface-3` / `--surface-4` | `--shadow-l3` (exists) | `--shadow-l3` (exists) | popovers, menus, dialogs, the palette |

New token: `--shadow-l1`. Hover moves a card from level 2 to level 3: 2 px up, with a 160 ms shadow crossfade done in CSS on a pseudo-element's opacity, so the shadow itself never animates (it would repaint).

### 1.3 Typography (additions)

| Token / class | Value | Use |
|---|---|---|
| `.type-display-xl` | Newsreader, `clamp(3.5rem, 9vw, 7.5rem)`, wght 380, `-0.03em`, lh 0.92 | landing wordmarks and headlines only |
| `.type-display` | existing greeting style, as a class | page titles (Today, Subjects, Schedule, Progress) |
| `.type-section` | Newsreader 22–28 px, wght 450 | panel titles, chart titles |
| `.type-label` | Geist Mono 11.5 px, uppercase, `0.14em`, `--text-faint` | section labels, chart axes |
| `.type-figure` | Newsreader, lining tabular figures, wght 380 | big numbers (stat values, countdowns) |
| `.type-annotation` | Geist Mono 10.5 px, `0.08em` | blueprint dimension labels, chart ticks |

The base scale (`--text-xs` … `--text-5xl`) is unchanged.

### 1.4 Spacing, sizes, radius

- **Spacing:** a 4-point scale, 4, 8, 12, 16, 24, 32, 48, 64, 96 (Tailwind `1 2 3 4 6 8 12 16 24`). Sections are separated by 48 (phone 32); cards have 20–24 px padding (phone 16).
- **Controls:** height 32 (compact, pointer devices only), 40 (default), 48 (primary and touch). On `pointer: coarse` every tappable thing is at least 44 × 44 (pad the hit area if the visual is smaller).
- **Icons:** 16 / 20 / 24 px, 1.5 px stroke (Lucide-style, as now).
- **Radius:** unchanged: chip 6, card 10, panel 14, pill 999. Landing art may use the arch's own geometry and is not bound by these.

### 1.5 Interactive states (one table for every control)

| State | Treatment |
|---|---|
| rest | level 2 (cards) or flat (rows, quiet buttons) |
| hover (pointer: fine) | cards: `y -2` + level 3; rows: `--surface-2` background; buttons: background step. 160 ms. Not on touch |
| press | `scale 0.98` on `springs.press`; rows: `--surface-2` |
| focus-visible | the existing 2 px accent outline, offset 2. Never removed, and never hidden by a sticky header (`scroll-margin-top` on focusable targets under it) |
| selected / current | `--accent-soft` background + text in `--accent` or `--text`; navigation uses the sliding `layoutId` pill |
| disabled | `--text-faint` text, no hover, `cursor: not-allowed`, `aria-disabled`. **Not opacity** (rule 8) |
| dragging | level 4, rotate 1.5°, cursor `grabbing` (dnd-kit owns the transform; Motion owns nothing on that element) |
| loading | a skeleton in the exact final shape (no spinner) for > 300 ms; < 300 ms shows nothing |

### 1.6 Breakpoints

Tailwind defaults, with one meaning each:

| Name | Width | Layout |
|---|---|---|
| phone | < 768 (`md`) | one column, bottom dock, sheets, 16 px gutters |
| tablet | 768–1279 | two columns where it helps, top header, dialogs |
| desktop | ≥ 1280 (`xl`) | the full 12-column dashboard, max content 1240 px |

`lg` (1024) is only used for in-between tweaks. Landing pages also test 1440 × 900, 834 × 1194 (iPad portrait) and 390 × 844.

---

## 2. Motion system

### 2.1 Who owns what (hard rule: one engine per element)

| Engine | Allowed in | Owns |
|---|---|---|
| Motion (`motion/react`) | everywhere | all app motion: springs, layout and `layoutId`, presence, gestures, `useScroll`, drawers and dialogs (`useSurface`), chart transitions that aren't Recharts' own |
| Motion+ (`motion-plus`) via `components/motion/` only | everywhere | `RollingNumber` / `DigitDrum`, `RevealText`, `TypeLine`, `useMagnetic`, **new** `EntryCurtain` (`useCurtains` iris) |
| GSAP + `@gsap/react` (+ SplitText, DrawSVG, CustomEase, all free) | `components/landing/**` only | landing timelines; every element it animates carries `data-engine="gsap"`, and Motion is never put on it |
| `@react-three/fiber` + `three` | `components/landing/gate/**` only | the Campus Gate scene and its camera |
| Recharts | `components/charts/**` only | the axes, bars and areas of the standard charts (its own animation, turned off under reduced motion) |
| React `<ViewTransition>` | `RouteView`, shared names in `lib/routes.ts` | route changes and card → page morphs (unchanged) |
| CSS | everywhere | hover shadows, popovers (`.surface-pop`), skeletons, the drop border, textures |

These go into `eslint.config.mjs` as `no-restricted-imports` with file overrides: `gsap*` outside `components/landing`, `three` / `@react-three/*` outside `components/landing/gate`, and `recharts` outside `components/charts` are errors.

### 2.2 Tokens (`lib/motion.ts`, additions)

```ts
// landing timelines (GSAP reads them in seconds through toGsap())
export const stage = { beat: 0.12, phrase: 0.6, scene: 1.2, act: 2.4 } as const;
export const cinematic = { ease: [0.65, 0, 0.35, 1] } as const;   // camera and big moves
// GSAP mirrors: CustomEase "cadence.out" = cubic-bezier(0.16,1,0.3,1), "cadence.inout" = (0.65,0,0.35,1)
export const gsapEase = { out: "cadence.out", inOut: "cadence.inout", in: "power2.in" } as const;

// hover and press (exists as `interaction`, extend)
export const interaction = { hoverLiftPx: -2, smallTileScale: 1.02, pressScale: 0.98, hoverMs: 160 } as const;

// charts
export const chart = { enterMs: 700, staggerMs: 30, updateMs: 450 } as const; // Recharts animationDuration etc.

// orbit
export const orbit = { secondsPerTurn: 60, settle: springs.settle } as const;
```

`--dur-hover: 160ms` is added to the CSS motion block.

### 2.3 Rules (V3 replaces MOTION.md rules 7 and 10; the rest stand)

1. App routes: no infinite animation anywhere (Today, Subjects, Schedule, Progress, Study). The existing e2e count of infinite animations on idle Today stays at 0, and the same check is added for `/progress`.
2. Landing routes: ambient loops are allowed (orbit rotation, Gate camera drift, dust motes). They pause when the tab is hidden (`visibilitychange`), when the hero is off screen (`IntersectionObserver`), on hover or focus inside the interactive area, and under reduced motion.
3. Every landing has a **Skip intro** control (appears at 600 ms, also Esc) that jumps the timeline to its end state, and a **Replay** in `/dev/landings`.
4. Landing → app: the clicked control starts `EntryCurtain` (iris from the pointer, the `--bg` colour). `routeMove()` returns `"none"` for `welcome*` → app, so the route's view transition does not run as well. The curtain reveals once React has committed, and then Today's own entrance plays.
5. Hover lift is CSS `transform` plus a pseudo-element shadow fade. Never Motion `whileHover` on a card that also has `layout`.
6. Charts: enter once when first in view (700 ms ink, bars staggered 30 ms, at most 8); on data change they tween to the new values in 450 ms. No looping, no bounce.
7. **Phones (`pointer: coarse` or < 768):** no parallax, no pointer-following, no autorotation (the orbit moves only when dragged), no particles; the Gate caps its device pixel ratio at 1.5.
8. **Reduced motion (OS or in-app):**
   - Landings show their final composition with a 200 ms fade, and Enter goes straight in (no curtain).
   - Charts render final values at once.
   - Hover lift is off; hover is a colour step.
   - Everything else as in V2.

### 2.4 Shared hooks and components

| Path | What |
|---|---|
| `components/motion/entry-curtain.tsx` | wraps Motion+ `useCurtains` (iris from the click point); `enter(href)` covers the screen, `router.push(href)`, reveals after commit; reduced motion: plain push |
| `components/landing/shared/use-landing-timeline.ts` | `useGSAP` + `gsap.matchMedia()` with `(prefers-reduced-motion: reduce)`, the in-app reduced flag and the breakpoints; returns `{ tl, skip(), replay() }`; registers CustomEase once |
| `components/landing/shared/use-ambient.ts` | the pause rules of §2.3.2 as a hook (`visible && inView && !hovered && motionAllowed`) |
| `components/landing/shared/landing-frame.tsx` | the common chrome: wordmark, Skip intro, theme toggle, the Enter CTA (a real `<a>`), the loading state, `?motion=reduced` support (for the gallery) |
| `lib/landing/destination.ts` | where Enter goes: `/onboarding` for a new device, `/today` for a returning one (the logic `RootGate` already uses, extracted and unit-tested) |

---

## 3. Routes

| Route | New? | Purpose |
|---|---|---|
| `/welcome` | unchanged | the V2 landing, still production until you choose a concept |
| `/welcome/gate` `/welcome/orbit` `/welcome/blueprint` `/welcome/desk` | new | the four concepts, each fully working and individually testable |
| `/dev/landings` | new | the comparison gallery (§5) |
| `/today` (`?date=`) | changed | the redesigned dashboard; another date is read-only |
| `/progress` | new | the full analytics page, fourth tab |
| `/focus` (`?material=&subject=`) | new | full-screen focus mode, sharing the one timer with Study |
| `/pulse` | new (A7) | the notification inbox as a page: Now, Held during focus, Later today, Earlier |
| `/schedule` (`?tab=calendar&view=month`) | changed | tabs: **Calendar** (Week \| Month), Exams, Deadlines, Semester; the query opens a tab and view directly (the sidebar's Calendar item uses it) |
| `/subjects`, `/subjects/[id]`, `/notes`, `/study/...` | restyled | same functionality, V3 design system |

`lib/route-motion.ts`:
- `placeOf` learns `progress`, `pulse` (both tab-level, depth 0) and `focus`.
- `/focus` is entered like Study: `study-in` / `study-out`.
- `welcome/*` → app is `none`, because the curtain covers it.
- The sidebar is the fixed frame during route changes: it is named `shell-sidebar`, like `shell-header` and `shell-dock` today, so pages move and it doesn't.

`app/page.tsx` (RootGate) is unchanged until the concept is chosen.

---

## 4. Component architecture

```
components/
  ds/                 design-system primitives (new; built in Task 1)
    surface.tsx       <Surface level={0|2|3|4}> background + shadow + radius
    card.tsx          <Card interactive actions={…}> hover lift, context-action slot (revealed on hover/focus-within, always visible on touch)
    section.tsx       <Section label="SUBJECTS" action={…}> mono label + rule + optional action
    stat.tsx          <Stat value label detail tone> big figure (RollingNumber), label, a line of context
    progress-rule.tsx hairline progress with unit ticks, done/remaining with hatch
    button.tsx        primary | quiet | ghost | danger, sizes 32/40/48, press feedback, loading
    icon-button.tsx   square, tooltip, 44px hit area on touch
    chip.tsx, kbd.tsx, empty-state.tsx (engraving + caption + one real action), skeleton.tsx
  art/                engraved SVG line art (new), all currentColor, optional `draw` prop
    arch.tsx colonnade.tsx drafting-grid.tsx book-stack.tsx desk-lamp.tsx paper-sheet.tsx compass-rose.tsx
  charts/             (new) everything that draws data; recharts allowed only here
    chart-frame.tsx   title, legend, empty state, "Show as table" toggle, reduced-motion switch, tooltip style
    semester-ring.tsx custom SVG: time elapsed (outer) vs revised (inner)
    subject-progress.tsx Recharts horizontal stacked bars, done/remaining per subject
    unit-grid.tsx     custom SVG small multiples: one cell per unit, filled by revised share
    weekly-activity.tsx Recharts bars: minutes read per day (7 / 28 days) + focus-block dots
    consistency.tsx   custom SVG 12-week calendar heat grid, streak and active-days figures
    exam-readiness.tsx custom: per upcoming exam, coverage rule with unit ticks + days left
    deadline-load.tsx custom: next 14 days, deadlines as diamonds on a ruler, overdue in urgency-now
  landing/            (new) gsap/three allowed here only
    shared/  gate/  orbit/  blueprint/  desk/
  today/              existing parts kept (instrument, timeline-strip, subject-deck, ledger, exam-hero,
                      footer-rail) + tiles/ (semester, tasks, next-class, this-week, academic-progress,
                      subject-overview, focus, recent-materials), date-stepper.tsx, day-banner.tsx
  focus/              (new) focus-screen.tsx, focus-dial.tsx, session-track.tsx
  progress/           (new) progress-screen.tsx (composes charts/)
  shell/              app-shell (sidebar + top bar), sidebar.tsx, top-bar.tsx, mobile-dock.tsx (+ More sheet),
                      wordmark.tsx, notifications-bell.tsx, pulse-inbox.tsx (shared by the popover and /pulse), profile-menu.tsx
  art/backdrop.tsx    the image slot (A2): an image from public/art if Sid supplied one, else the engraving
  schedule/           + month-view.tsx
lib/
  analytics/          (new) pure functions, unit-tested; the only source for every chart number
  landing/destination.ts
  focus.ts            (exists) extended: reset, block log
```

Existing `components/ui/segmented.tsx` and `hold-to-confirm.tsx` move into `ds/`, with re-exports left at the old paths for one task, then removed.

### 4.1 Analytics data model (`lib/analytics`): no invented numbers

| Function | Input (existing tables) | Output | Notes |
|---|---|---|---|
| `semesterProgress(sem, now)` | `semesters.startDate/endDate` | `{ elapsed: 0–1, daysLeft, week, weeks }` | time-based |
| `revisionProgress(subjects, groups, materials)` | `materials.revision` per `groupId` | per subject `{ revised, inProgress, total }`, per unit the same, overall | PDFs only (`kind: "pdf"`) |
| `weeklyActivity(sessions, now, days)` | `studySessions` | per local day `{ minutes, sessions }` | duration = `endedAt − startedAt`, capped at 4 h per session; a session with no `endedAt` counts only if it is the live one |
| `focusBlocks(log, now, days)` | **new** `focusLog` table | per day count | see §4.2 |
| `consistency(sessions, now, weeks)` | `studySessions` | `{ activeDays, currentStreak, longestStreak, grid }` | a day counts with ≥ 10 minutes |
| `examReadiness(exams, groups, materials, now)` | `exams` (its units) + revision | per upcoming exam `{ coverage, units, daysLeft }` | reuses `lib/today` coverage logic, does not duplicate it |
| `deadlineLoad(deadlines, now, days)` | `deadlines` | per day `{ due, overdue, done }` | |

Every chart's numbers come from one of these, and the e2e for charts checks the rendered values against the same function on the seeded data. When a series is empty, `ChartFrame` shows an empty state that says what will fill it ("Read a PDF in Study and your reading time appears here"), never zeros pretending to be data.

**Demo data:** `lib/dev/demo.ts` gets an option for 28 days of study sessions and focus blocks, used only by `/dev/pulse` and `?demo=` seeds. Anything shown from it carries the existing "Seeded:" dev context; production users never see it.

### 4.2 Schema change (additive)

Dexie version 3 adds `focusLog: "id, startedAt, subjectId, materialId"` with rows `{ id, startedAt, endedAt, minutes, subjectId?, materialId?, completed: boolean }`.
- Written when a focus block finishes or is stopped early (with `completed: false`), from Study and from `/focus`.
- `StudySession.focusBlocks` keeps being written as now, so nothing downstream changes.
- Backup and restore include the new table (`lib/backup`). An old backup without it restores with an empty table.
- Unit tests cover the migration and the backup round-trip.

No other table changes. File storage, uploads and processing are untouched.

---

## 5. The four landing concepts

Shared for all four:
- `LandingFrame` gives the wordmark (top left), Skip intro, theme toggle and Enter.
- Enter is a real link to `destination()`; with JavaScript it plays `EntryCurtain`.
- Below the hero, each concept reuses the V2 feature sections (`components/welcome/*`: week, exams, PDFs, sky), so the explanation of the product stays consistent. Only the first screen differs.
- Every number on a landing page is either real (the visitor's own data, if they have any) or explicitly sample ("A sample week"), as V2 does now.

Timelines are in ms from first paint. "→" marks the start of a tween; each line names the engine.

### 5.1 A. The Campus Gate (`/welcome/gate`)

Tagline (A5): **Your semester, in flow** The hero takes `<Backdrop slot>` (A2), engraving by default.

**Composition:**
- A colonnade of three round arches receding along a path, distant roofline silhouettes, and low afternoon sun from the left.
- Warm haze (`fog` in the `--bg` colour), the wordmark set large over the sky, and a single CTA, "Enter".
- Dark theme (or Auto at night): the same scene at dusk, with lamplight in the arches and a cool moon.

**Build:**
- An R3F `<Canvas>` in a `next/dynamic` client component, `ssr: false`.
- Geometry made in code: arches are `ExtrudeGeometry` of a rectangle with a semicircle, piers are boxes, plus a floor plane. `MeshStandardMaterial` in stone colours read from CSS variables at mount.
- One `DirectionalLight` (1024 shadow map), a `HemisphereLight`, and `fog`.
- 40 dust motes as one `Points` object, desktop only.
- Under 30 draw calls.
- The poster (`art/arch.tsx` + `colonnade.tsx` as a layered SVG engraving of the same view) paints first and stays as the fallback when WebGL is unavailable, `navigator.deviceMemory ≤ 2`, the device is slow (the first 30 frames average more than 24 ms), or motion is reduced.

**Sequence:**

| Time | What | Engine |
|---|---|---|
| 0 | poster engraving visible; canvas loading | CSS |
| canvas ready → 0–800 | poster fades out while the 3D scene fades in from `--bg` (same viewpoint) | GSAP on the poster's opacity |
| 200–1400 | light rises (directional 0 → 1.6, haze density 0.06 → 0.035) | GSAP on uniforms |
| 600–1800 | wordmark letters rise and fade in, 40 ms each | GSAP SplitText |
| 1800–2200 | tagline and Enter fade up | GSAP |
| 2200 onward (idle loop) | camera drifts forward 0.3 units over 14 s and back (yoyo, sine); motes drift; pointer adds ±1.5° of look (desktop) | GSAP + R3F `useFrame` (reading a GSAP-owned object) |
| Enter, 0–1400 | camera dollies through the middle arch (z −8 → +2, FOV 42 → 54, `cadence.inout`); wordmark and CTA fade out in the first 300 ms | GSAP |
| Enter, 1000–1400 | the frame fills with `--bg` as the camera passes the arch; `EntryCurtain` takes over the colour so the hand-off is seamless | GSAP → Motion+ |
| after commit | Today's own entrance plays | Motion |

**Reduced motion:** the engraving, the wordmark and Enter. No canvas.

**Phone:** device pixel ratio capped at 1.5, no motes, no pointer look, and the camera drift halves.

**Budget:** poster and text first, with LCP under 1.5 s locally. The 3D chunk is at most 220 KB gzip, loaded after first paint. 50 fps or better on an M1 at 1440 × 900.

### 5.2 B. The Orbit (`/welcome/orbit`): Motion only, no GSAP and no Three.js

Tagline (A5): **Plan · Study · Track · Grow**. The hero takes `<Backdrop slot>` (A2), engraving by default.

**Composition:**
- The Cadence dial (the existing `Instrument` geometry, decorative variant) in the centre.
- Five modules on a tilted elliptical orbit: Study, Subjects, Schedule, Exams, Progress.
- 3D comes from CSS: `perspective: 1400px` on the stage, the ring at `rotateX(62deg)`, and each module counter-rotated so it faces the viewer. Modules are real `<button>`s, so text is crisp and they can be focused.

**Module content (real or explained, never invented):**
- A returning visitor sees their own numbers. Study: the last PDF and its page. Subjects: the count and the best coverage. Schedule: the next class. Exams: the next exam's days left. Progress: the semester's elapsed %.
- A new visitor sees one sentence about the feature instead.

**Sequence:**

| Time | What | Engine |
|---|---|---|
| 0–700 | dial scales 0.92 → 1 and fades in; its ring draws (`pathLength`) | Motion |
| 500–1700 | modules fly from the centre to their orbit slots, staggered 120 ms (`springs.gentle`) | Motion |
| 1700 onward | the ring turns 360° every 60 s (a motion value advanced in `useAnimationFrame`, transform only) | Motion |
| hover or focus on a module | the ring eases to a stop (`springs.settle`); the module lifts (`translateZ 40px`, level 4 shadow); its detail panel unfolds below it | Motion |
| drag on the stage | turns the ring with inertia (`inertia`, `power 0.3`) | Motion gestures |
| select (click, Enter or Space) | other modules fade to 0.3 and drop 12 px; the chosen module's `layoutId` card grows to fill the viewport (400 ms), then `EntryCurtain` and the route (its section for a returning visitor, onboarding for a new one) | Motion + Motion+ |

**Keyboard:** ← / → move focus around the ring, and the ring rotates to bring the focused module to the front. Home and End also work.

**Reduced motion:** a static ring with no rotation; selecting goes straight to the route.

**Phone:** a flat ring (no tilt) of five 64 px modules around a 200 px dial. No autorotation; it turns only when dragged. Tap shows details, and a second tap enters.

**Budget:** under 20 KB of new JavaScript; MotionScore A.

### 5.3 C. The Blueprint (`/welcome/blueprint`)

Tagline (A5): **Build your academic flow** The hero takes `<Backdrop slot>` (A2), engraving by default.

**Composition:**
- Drafting paper (`--surface-1` with the `--stone-faint` grid: 8 px minor, 40 px major).
- Ink lines in `--stone`, dimension annotations, a title block in the bottom right ("CADENCE · SHEET 1 OF 1 · SCALE 1:1"), and a compass rose.
- No blue: in dark, cream lines on brown. The drawing is the dashboard's own layout.

**Sequence:**

| Time | What | Engine |
|---|---|---|
| 0–900 | major grid lines draw (DrawSVG), left to right, then top to bottom, 15 ms stagger; minor grid fades to 0.6 | GSAP |
| 600–1900 | outlines of the dashboard trace in: header bar, dial circle, exam card, ribbon, four register rows | GSAP DrawSVG |
| 900–2100 | dimension lines draw with their numbers typed ("1240", "24 h", "08–20") | GSAP SplitText |
| 1900–3000 | layers assemble: hatch fills, then each block lifts off the sheet (y −4 px, a level 2 shadow fades in) in reading order | GSAP |
| 3000–4200 | the drawing turns into a live preview of Today built from real components in a `preview` mode with labelled sample data. Each outline crossfades into its component (outline opacity → 0 while the component's clip-path opens from the outline's box); navigation and widgets settle last | GSAP |
| 4200 | Enter and "Open your own" appear | GSAP |
| hover (idle) | hovering a preview block shows its blueprint annotation again (a callout with the part's name and what it does) | CSS + Motion |

**Reduced motion:** the finished preview with its annotations visible, and Enter.

**Phone:** a vertical sheet (the phone layout's drawing), grid 6 / 30 px, and annotations limited to three.

**Budget:** under 60 KB including GSAP and its plugins.

### 5.4 D. The Desk (`/welcome/desk`)

Tagline (A5): **A focused semester** The hero takes `<Backdrop slot>` (A2), engraving by default.

**Composition:**
- A desk seen from above at a slight angle, with warm lamplight from the top left (`--sunlight` radial).
- An open notebook (centre) that is Cadence's Today on paper, a stack of books (right), a pencil, a sticky note with the **real date**, and a mug ring.
- Everything is engraved line art with paper fills and natural shadows (level 2/3 tokens).

**Sequence:**

| Time | What | Engine |
|---|---|---|
| 0–800 | the lamp light rises (radial opacity 0 → 1), paper grain fades in | GSAP |
| 400–1800 | materials slide in from off-desk with a small settle: books from the right (x 60 → 0, rotate 4° → 1.5°), notebook from below, pencil rolls in (x + rotate), sticky note drops (y −20 → 0, rotate −6° → −2°) | GSAP |
| 1800–2600 | focus pull: the background layers go from `blur(0)` to `blur(2px)` while the notebook stays sharp (filter on one layer at a time, 800 ms) | GSAP |
| 2600–3800 | the notebook's page writes itself: today's date, the next class and an exam line in the visitor's real data (or "A sample day", labelled), ink drawn with DrawSVG and text by line | GSAP |
| 3800 | "Open today" CTA | GSAP |
| idle | pointer parallax: three depth layers at ±12, 8 and 4 px | Motion `useSpring` on pointer, desktop only |
| Open today | the notebook's page scales and straightens to fill the screen (Motion `layoutId` onto a full-viewport sheet, 400 ms), then `EntryCurtain` → `/today` | Motion + Motion+ |

**Reduced motion:** the finished desk, no parallax.

**Phone:** a top-down crop where the notebook fills the width, books and pencil are reduced to edge details, and there is no parallax.

**Budget:** under 60 KB.

### 5.5 `/dev/landings` (comparison gallery)

- A toolbar with the concept (Gate | Orbit | Blueprint | Desk), the device (Desktop 1440 × 900 | Tablet 834 × 1194 | Phone 390 × 844), Motion (Full | Reduced), Replay, and Open full page.
- One `<iframe>` at a time, scaled to fit, at the chosen size. Running four 3D or GSAP pages at once would misrepresent their performance.
- A strip of four static posters beneath, one per concept, from `e2e-shots`, for side-by-side comparison.
- The gallery never sets the production landing page. That stays a separate step after you choose.

---

## 6. Screens

### 6.1 The shell: sidebar, top bar, phone dock (A1, A6, A8)

**Desktop (≥ 1280): a sidebar, 232 px, fixed, full height.**
- **Always dark.** It is wrapped in `data-theme="dark"`, so the existing dark tokens resolve inside it in either theme, the same mechanism the landing page's sky panel uses. In the dark theme it also uses `--surface-0` and a right `--border`, so it still reads as a separate panel.
- **From top to bottom:**
  - The **wordmark** "Cadence." (Newsreader, with the period in `--accent-terracotta`).
  - **Navigation:** Today, Subjects, Study, Schedule, Calendar, Analytics, Pulse, each with a 20 px icon and its label.
  - A **profile block** at the bottom: initial avatar, name, and "Semester 3", with a gear that opens the profile menu.
- **The active item** has a lighter pill that slides between items (`layoutId`, `springs.snappy`), plus `aria-current="page"`.
- **Where each item goes:**
  - **Study** opens the last PDF you read, on its page (the `resume` that Today already computes). With nothing read yet it goes to `/subjects`, and its tooltip says "Open a PDF to start studying".
  - **Calendar** opens `/schedule?tab=calendar&view=month`.
  - **Analytics** opens `/progress`.
  - **Pulse** opens `/pulse`, and shows the inbox's unseen count as a small badge.
- **A8:** an item is rendered only when its destination exists. Analytics appears after T11, Pulse after T12 and Calendar after T13.
- **During route changes** the sidebar is the fixed frame (`shell-sidebar`).

**The top bar** sits inside the content column above each page and is sticky (level 3 once the page scrolls).
- **Left:** the date stepper (‹ Mon, Nov 24 ›). It shows on Today and Schedule only, where it sets `?date=` (Today) or the visible week or month (Schedule). A click on the date opens a small calendar popover, and "Today" returns.
- **Next to it:** the Pulse capsule (live now / next, unchanged behaviour).
- **Right, in order:**
  - **Search:** an icon button with a ⌘K hint that opens the palette.
  - **The bell:** opens the inbox popover and shows a count of unseen reminders.
  - **Quick add:** a quiet button that opens the existing quick-add menu (Deadline, Exam, Extra class, Upload PDFs, Subject). Its keyboard hint is `N`, a new single-key shortcut with the same rules as D/W: never while typing.

**Tablet (768–1279):**
- The sidebar becomes a 72 px icon rail: still dark, with labels as tooltips, the wordmark reduced to "C.", and the profile as just the avatar.
- The top bar is the same, with the date stepper collapsed to ‹ ›.

**Phone (< 768):** no sidebar.
- **Top bar:** wordmark, Pulse capsule, bell and the profile avatar.
- **Bottom dock (five items):** Today, Subjects, Schedule, Analytics, More. Before T11 Analytics is left out and the dock has four.
- **More** opens a sheet with Study (resume), Calendar, Pulse, Search, Quick add and Settings. Every item in it works; items whose pages don't exist yet are left out (A8).
- The date stepper sits on Today's masthead.

**Profile menu:** the existing Settings and More items (theme, accent, reduced motion, backup, shortcuts, About Cadence, and Dev tools in development), headed by the student's name and semester.

### 6.2 Today: tiles (A2, A3, A4)

**Desktop:** the content column is the viewport minus the sidebar, with a maximum of 1240 px and 32 px gutters, on 12 columns.

```
┌ MASTHEAD   cols 1–7: italic date · "Good afternoon, Sidharth." · summary line built from real data:
│            "You're 68% through the semester. Two classes left today and one thing due."
│            [day banner when ?date ≠ today]
│            cols 8–12: the Instrument (dial), unchanged in function
│            behind the whole masthead: <Backdrop slot="today"> (engraved arches by default; Sid's image if supplied)
├ EXAM CARD  (exam season only, full width, as now)
├ ROW 1   [Semester 4]        [Today · N tasks 4]          [Next class 4]
├ ROW 2   [This week 3]  [Academic progress 3]  [Subject overview 3]  [Focus 3]
├ ROW 3   Recent materials: up to 3 cards + [Add material]                     View all →
├ RIBBON  (Day | Week), unchanged behaviour
├ REGISTER (cols 1–8): richer rows             │ LEDGER (cols 9–12): exams + deadlines, filters
└ FOOTER RAIL: Continue · Resume, storage, back up
```

Every tile is a `Card` (level 2) with a `.type-label` title and one real action. Contents and data sources:

| Tile | Shows | Data | Action |
|---|---|---|---|
| **Semester** | a ring: time elapsed (outer arc, accent) and revised share (inner arc, hatch for remaining); centre `68%` with "16 weeks · 5 remaining" | `semesterProgress`, `revisionProgress` | the whole tile links to `/progress` |
| **Today · N tasks** | up to 5 rows. Each is a deadline (overdue, due today, or due in the next 7 days) or an exam within 3 days ("Revise Thermodynamics"), sorted by urgency, with a chip: **Overdue** (`--urgency-now`), **Today** (`--urgency-near`), **This week** (faint), **Exam in 2d** (`--urgency-near`) | `deadlines`, `exams` (existing) | the checkbox completes a deadline (the existing completion with its 6 s Undo); an exam row goes to its Revise next PDF; "View all" goes to the Ledger |
| **Next class** | subject, a countdown chip "In 25 min" (`RollingNumber`), time range, room; the `book-stack` engraving at the bottom right | the existing `classes` | an arrow opens the subject; on another date it shows that day's first class |
| **This week** | bars of minutes read Mon to Sun, today highlighted, focus blocks as dots above the bars | `weeklyActivity`, `focusBlocks` | the tile links to `/progress#activity` |
| **Academic progress** | "Completed units 14 / 20" (a unit is complete when every PDF in it is revised), percent, and a `ProgressRule` with unit ticks | `revisionProgress` | links to `/progress#units` |
| **Subject overview** | a donut of the revised share per subject: the top 3 by PDF count plus "Others", with a legend and % | `revisionProgress` | a legend row opens that subject |
| **Focus** | 25:00 as a `DigitDrum`, a play/pause button that starts the shared timer here, the session track (blocks done today), and "Deep work" as the label | `lib/focus`, `focusLog` | play / pause / reset work in place; "Open focus mode" goes to `/focus` |
| **Recent materials** | up to 3 PDFs most recently opened (title, subject and unit, revised check) + an **Add material** tile | `resumeBySubject` / study sessions, materials | a card opens Study on its page. Add material runs the **existing** upload action (Quick add → Upload PDFs), unchanged; it is not the future import flow |

Empty states, in the tile's shape and never zeros pretending to be data:
- **Semester:** no semester dates yet, with a link to set them in Schedule.
- **Tasks:** "Nothing due this week."
- **This week:** "Read a PDF in Study and your reading time appears here."
- **Recent materials:** only the Add material tile.

**Register rows** use `Card interactive`:
- Name, completion %, a unit progress rule (with ticks), the next assessment and the nearest deadline.
- On hover, context actions appear (Open, Study next, Add deadline). A click unfolds the existing detail with related materials (the three most recent PDFs, linked).
- The "No materials yet" rows become one quiet line each, with an "Add PDFs" action, so empty subjects stop looking like broken cards.

**Other days (`?date=`):**
- A day banner: "Viewing Tue 24 Nov · read-only · Back to today".
- The Ribbon shows that day's classes with no Now tab. The dial shows that day's arcs and no sun.
- The Tasks tile shows what is due that day.
- The Focus tile is hidden. Editing actions (Skip, Move, Mark done) are hidden, not disabled.
- Arrow keys step days when focus is on the stepper.

**Backdrop (A2), `components/art/backdrop.tsx`:**
- **Source:** it looks up `slot` in `lib/art/backdrops.ts`, a static list of files that actually exist in `public/art/` (`today-light.webp`, `today-dark.webp`, `gate-light.webp`, …). Sid adds a file and one line, and nothing else changes.
- **Fallback:** with no file it renders the engraving for the slot (`arch` + `colonnade` for today and gate, `drafting-grid` for blueprint, `desk-lamp` + `book-stack` for desk) in `--stone` at low weight.
- **Placement:** images sit behind the masthead's right half, masked into the paper with a gradient (`mask-image`) and capped at 0.35 opacity in light and 0.22 in dark. They are never under the greeting's text column.
- **Behaviour:** decorative (`aria-hidden`), at most 200 KB, loaded with `fetchpriority="low"`, and fading in once loaded (CSS opacity, 300 ms).

**Tablet (768–1279):**
- The masthead stays two columns and the dial shrinks to 220 px.
- Row 1 is three tiles and row 2 is 2 × 2.
- Recent materials is a 2-column grid.
- The Register is full width; the Ledger sits beside it from 1024 px and below it otherwise.

**Phone, designed for the phone, not squeezed:**
- **Masthead:** the greeting, the date stepper, and a **Now strip**. The strip is a 56 px mini-arc of the day with the sun, the time, and the next class, which takes you to the Ribbon. The full dial is one tap away (a sheet). The Backdrop is a soft band behind the greeting.
- **Then, in order:**
  - **Tiles:** Semester and Next class side by side (compact), then Today's tasks (full width), Focus (full width), and This week (7 bars, 160 px high).
  - **Progress and materials:** Academic progress and Subject overview side by side, then Recent materials as a sideways-scrolling row of cards inside its own row (the page itself never scrolls sideways).
  - **The rest:** the exam card (in season), the Ribbon, the Register, the Ledger and the footer rail.

### 6.3 Progress (`/progress`)

| Row | Desktop | Phone |
|---|---|---|
| 1 | Semester ring (large) + 3 stats: weeks left, PDFs revised (n of m), study time this semester | ring full width, stats 3 across |
| 2 | Subject progress (stacked bars, all subjects, sorted by exam date) | same, bars full width |
| 3 | Unit grid (small multiples per subject) │ Exam readiness | stacked |
| 4 | Weekly activity (7 / 28-day toggle) │ Consistency (12 weeks) | stacked, 28-day view becomes 4 rows of 7 |
| 5 | Deadline load (next 14 days) | full width |

Every chart has a tooltip (keyboard-reachable by focusing the plot, then arrow keys), a legend when there is more than one series, and a "Show as table" toggle. Clicking a subject's bar goes to that subject.

### 6.4 Subjects, Subject space, notes

- **Subjects grid:** cards on `Card interactive`. Each shows the pigment stripe, glyph ring, % and unit rule, the next assessment, and a hover action (Study next). The morph is unchanged.
- **Subject page:** a header band with name, completion, a unit progress rule, upcoming assessments and deadlines (real data), then the existing board on the new surfaces.
- **The "materials" area stays a self-contained region** (`<section data-region="materials">`) with its own toolbar slot. The future flow (import from laptop, choose subject and unit, edit details) can attach there without changing the page layout. Nothing of that flow is built now.
- **Notes:** restyled only.

### 6.5 Study and Focus

- **Study:** restyled chrome only (the top bar on `Surface level 4` at rest, the new buttons). It is still still: no new motion. The timer button opens a small popover with Start / Pause / Reset and a link to **Open focus mode**.
- **`/focus`** is a distraction-free full screen:
  - The header and dock are hidden, and Esc or "Leave" returns.
  - In the centre is a large focus dial: a 25-minute arc that shrinks as time passes, with the time in `.type-figure` and `DigitDrum` digits.
  - Controls: Start / Pause / Reset (and Skip break), plus a session track of four blocks that shows which are done.
  - An optional "What are you studying?" picker (subject, or a PDF) logs the block against it.
  - When a block completes: the arc closes, a quiet ink check draws (700 ms), the text "Block 2 of 4 done. Take five." appears, and the break starts. A system notification is sent only if the student has turned notifications on.
  - Nudges are held, as now. There is no ambient motion. Reduced motion means no arc sweep: only the numbers change.
  - It shares `lib/focus.ts`, so a block started in Study shows here and vice versa.

### 6.6 Schedule

- **Tabs:** Calendar, Exams, Deadlines, Semester.
- **Calendar:** Week | Month (a `Segmented` inside it).
  - **Week:** the existing editor, plus a red "now" line on today's column (moved once a minute, transform only).
  - **Month:** a 6 × 7 grid where each day shows class count dots in subject colours, exam diamonds and deadline ticks. A click opens the day in Week, scrolled to it; a long-press or Enter shows a day popover.
- The import and photo flows are unchanged.

### 6.7 Pulse, ⌘K, sheets

- The Pulse capsule is unchanged in behaviour and restyled on level 2 / 4. The inbox is new (§6.1). One component, `pulse-inbox.tsx`, renders the bell's popover and the `/pulse` page (A7). The page adds the day's earlier reminders and a link to reminder settings in the profile menu.
- ⌘K gets the new surfaces, a "Progress" group (jump to a subject's progress), and "Focus" actions (Start a focus block, Open focus mode).

---

## 7. Accessibility, performance, quality gates

- **Contrast:** every new token pair goes into `contrast-pairs.ts`. Charts use colour plus pattern (hatch) plus labels.
- **Keyboard:** every chart has a focusable plot and table view; the orbit has ← / →; every landing has Skip intro and Esc.
- **Screen readers:**
  - Canvas and decorative SVG are `aria-hidden`, with a text equivalent next to them.
  - Each landing's hero has an `<h1>` and a one-sentence description.
  - Each chart has a `<figcaption>` summary built from the same `lib/analytics` result ("You read 3 h 10 min this week, most on Wednesday").
- **Performance:**
  - The landing budgets in §5. App routes keep MotionScore S where they are S now, and A or better at worst.
  - The charts chunk is lazy and loaded on view.
  - CLS stays at 0 on Today, which has a reserved height for every chart frame.
- **Tests:**
  - Unit tests for `lib/analytics`, `destination`, the focus timer (reset, block log), the Dexie v3 migration and the backup round-trip.
  - e2e:
    - Each landing loads, Skip intro, Enter reaches the right destination, and reduced motion shows the end state.
    - The orbit keyboard works.
    - Chart values match the functions.
    - `?date=` is read-only.
    - Focus start, pause, reset and completion.
    - Month view click-through.
    - The bell opens the inbox.
    - Phone layouts have no horizontal overflow.
    - axe in light, dark and two Auto palettes on every new page.
  - Existing tests touched by the redesign are updated in the same task, never deleted to make them pass.
- **Gates for every task:** `npm run typecheck`, `npm run lint`, `npm test`, `node scripts/check-contrast.mjs`, `npm run build`, `node scripts/check-ocr-bundle.mjs`, and the affected e2e files (outside the sandbox, `npm run e2e:all` at checkpoints).

## 8. Dependencies

| Add | Version | Why |
|---|---|---|
| `gsap`, `@gsap/react` | ^3.15, ^2.1 | landing timelines (free standard licence) |
| `three`, `@react-three/fiber` | ^0.187, ^9.8 | Campus Gate only. Fiber requires React < 19.4, so **React stays pinned to 19.3.x** until Fiber allows newer |
| `recharts` | ^3.11 | standard charts |

Remove: `@radix-ui/react-slot` (unused). Not adding: `@react-three/drei` (its helpers aren't needed for a scene this small; saves weight), `@visx/*`, any image assets or font services.

## 9. Risks and what to do about them

| Risk | What to do |
|---|---|
| Gate frame rate or weight | poster-first; slow-device check; DPR cap; draw-call budget; the 3D chunk is lazy |
| Recharts looks generic | the signature charts are custom SVG; Recharts is themed through `ChartFrame` (no default grid, ink axes, mono ticks) |
| GSAP and Motion fighting over an element | the `data-engine` rule + lint scope + review at each checkpoint |
| Large e2e churn | each task updates its own tests; `e2e:all` at every checkpoint |
| A browser killed mid-run here | keep each capture or test session under about 30 s, as in V2 |
| Scope | the task list has 9 checkpoints; nothing moves on without your approval |
