# Cadence: every animation, where it lives, and where Motion+ really comes in

Written 2026-11-17 for the UI/UX polish round. Pair it with the screenshots and recordings in `docs/gallery/` (see `docs/gallery/README.md`). Regenerate them any time with `npm run shots` (production server on :3101 first).

## The honest picture: three sources, one of them Motion+

| Source | What it is | Cost |
|---|---|---|
| **Motion+ (paid)** | `motion-plus` package, always through `components/motion/`: `AnimateNumber` → `RollingNumber` (countdowns, %, counts; fixed-width numbers use Cadence's own digit drums since stage 12), `AnimateText` → `RevealText` (the Today greeting, the landing headline), `useMagneticPull` → `useMagnetic` (the Revise button, the landing's Start button), `Typewriter` → `TypeLine` (one line on the landing page only). | Your licence |
| **Motion (free)** `motion/react` | Springs, `layout`/`layoutId`, `AnimatePresence`, `useInView`, `pathLength`. Most animation in the app. | Free |
| **Motion UI patterns (ported by hand)** | Border Beam (retired from Today), Hold-to-confirm, Segmented toggle, Command palette choreography. Rebuilt on Cadence tokens from Motion UI's source; the `@motion/ui-theme` package is deliberately NOT installed. | Reference only |
| **React native view transitions** | Every route change (`RouteView` in each page; the direction is played on the snapshots with WAAPI, `lib/route-motion.ts`) and the card → page shared-element morphs (`share="morph"`). Not Motion. | Free |
| **Plain CSS** | Skeleton sheen, PDF page fade-in. | Free |

So when you say "add animations later through Motion+": the big untapped Motion+ catalogue (Typewriter, split/stagger text, Magnetic, Carousel-style pieces, `AnimateView`, Cursor, etc.) is mostly not in the app yet. Candidates are listed at the bottom.

## Motion language (`lib/motion.ts`)

- **Springs (anything you touch):** `snappy` 420/32 (buttons, chips, toggles), `smooth` 260/30 (cards, panels, Pulse), `gentle` 160/24 (onboarding flights, hero).
- **Tweens (things the system does):** micro 130 ms, ui 240 ms, screen 400 ms, hero 900 ms, ambient 4 s. Exits run at 0.7× enters (`exitAfter()`). Stagger 35 ms, max 8 items.
- **V2 stage 3M tokens:** `springs.panel` {400, 38} (dialogs, sheets, the drawer, the thumbnail rail, the search bar; settles in ~240 ms), `tweens.route` 280 ms out-expo (page changes), `tweens.scan` (linear; only glides between real progress reports). Lists: 40 ms stagger, capped at 8, first arrival only. Nothing that appears or leaves takes more than 400 ms (MOTION.md rule 9).
- **Reduced motion:** `useTransition()` swaps any spring for a 120 ms opacity fade; `useMotionAllowed()` gates loops. OS setting or the in-app toggle both work. View transitions collapse to ~0 ms in CSS.
- **House rules (docs/MOTION.md):** one attention effect per screen; no ambient motion in Study Mode; animate transform/opacity only; no layout shift from an animation.

## Inventory by screen

(Screenshot numbers refer to `docs/gallery/`.)

### Landing page `/welcome` (V2 stage 3L, "The colour of your sky")
Static, painted in the visitor's Auto palette for right now. One scroll listener drives everything scroll-linked (`components/welcome/page-scroll.tsx`); nothing loops.
| Animation | How | File |
|---|---|---|
| The 24-hour dial (sample classes, the visitor's sun and clock) draws itself; two ticked rings behind it turn slowly with scroll, never with time | the Instrument's own entrance; `useTransform(scrollY)` → `rotate` | `hero.tsx`, `welcome-rings.tsx` |
| Headline word by word; one line typed once (cursor blinks twice, then goes) | **Motion+ `AnimateText`** (`RevealText`), **Motion+ `Typewriter`** (`TypeLine`, space reserved so nothing shifts) | `hero.tsx`, `components/motion/type-line.tsx` |
| "Start your semester" leans toward the pointer | **Motion+ `useMagneticPull`** (`useMagnetic`) | `parts.tsx` |
| "Your week": pinned; class blocks start scattered and settle into the week as you scroll | section progress → x / y / rotate / opacity per block | `week-section.tsx` |
| "Your exams": countdowns roll down to the real number of days, unit ticks fill, once in view | `RollingNumber fixedWidth` (transform-only digit drums: always two digits; stage 12), `scaleX` ink tween | `exams-section.tsx` |
| "Your PDFs": matches light up, the current-match ring steps 1 → 3 (1.15 → 1 each time), the count rolls | Motion, `RollingNumber` | `pdf-section.tsx` |
| "Your sky": pinned, full window; scroll scrubs the palette from before dawn to night (the Auto theme's own colours, every 5 min), the sun then the moon travel the dial | direct writes of `data-theme` + sun variables per step; `rotate` on the body | `sky-section.tsx`, `lib/welcome/sky-scrub.ts` |
| Dots near the mouse brighten and grow (the lattice itself is the body's CSS dots); frames only while the mouse moves, stopping 300 ms after | a 264 px canvas that follows the pointer | `dot-field.tsx`, `lib/welcome/dot-glow.ts` |
| "Start your semester": the dial shrinks into onboarding's "Cadence" wordmark | shared view-transition name `brand-mark`, class `.brand` | `hero.tsx`, `steps-intro.tsx`, `globals.css` |
| Reduced motion: plain text, every section in its finished state, nothing pinned; the sky is four still panels | | all of the above |

### Onboarding (01–09, video 1)
| Animation | How | File |
|---|---|---|
| Step slide in/out (±28 px + fade, `popLayout`) | Motion `AnimatePresence`, spring `slide` | `components/onboarding/onboarding.tsx` |
| Choices dock into the top bar (field/branch/year chips fly up) | Motion shared `layoutId` (`ob-field-*`, `ob-disc-*`) | `steps-programme.tsx`, `frame.tsx` |
| Branch chips stagger in (35 ms each) | Motion spring + delay | `steps-programme.tsx` |
| Horizon line / "timeline" that becomes Today's timeline | Motion `layout` + shared horizon | `onboarding.tsx` |
| **Assembly:** overlay fades, real Today flies in from the same elements | `LayoutGroup` + `layoutId` + `TodayView flight` | `onboarding.tsx`, `components/today/today-view.tsx` |

### Today — "The Almanac" (rebuilt 2026-11-21; screenshots in `docs/redesign/shots/`)
Nothing on Today loops. Everything below is a response to the student or a one-off.

| Animation | How | File |
|---|---|---|
| **Entrance**, once per browser session, about 1.2 s: greeting reveals word by word; date and summary fade; the instrument's hour ticks draw round the dial (one path), its class arcs draw, the sun sweeps from midnight to now while the centre clock rolls up from 00:00, the exam arc draws; the exam card rises while its digits roll up from 00. Below the first screen, the Schedule, Register, Ledger and footer each fade and rise 8 px once as they scroll into view (`whileInView`, `once`). Never in onboarding's hand-off, never under reduced motion, never on a second visit | Motion opacity + ≤12 px y, `pathLength`, a rotating group (transform) for the sun; **Motion+ `AnimateText`** (`RevealText`), **`AnimateNumber`** (`RollingNumber`) | `components/today/entrance.ts`, `today-view.tsx`, `instrument.tsx` |
| **Exam countdown digits roll** (03d 04h) | **Motion+ `AnimateNumber`** via `RollingNumber` | `components/motion/rolling-number.tsx`, `exam-countdown.tsx` |
| Exam card steps between exams (‹ 1 of 3 ›, ← / → keys); the card slides in the direction of travel | `AnimatePresence popLayout` | `exam-hero.tsx` |
| "Revise next" button leans toward the pointer (≤ 6 px); its label re-reveals only when the next PDF changes | **Motion+ `useMagneticPull`** (`useMagnetic`), `RevealText` | `exam-hero.tsx` |
| Unit ticks: tooltip, jump to the unit | Radix Tooltip, links to `#unit-…` | `unit-ticks.tsx` |
| **Ribbon**: the Now tab springs to each new minute; the elapsed part of the current class fills as the clock advances; class blocks open a popover (Skipping today / Undo / Open subject / Edit in Schedule) | Motion spring `settle`; Radix Popover with CSS `.popover-content` (140 ms) | `timeline-strip.tsx`, `ribbon-popover.tsx` |
| **A class moved today lifts and drops into its new time** (V2 stage 4): the block slides to its new place on the Ribbon while it rises 8 px and grows 3%, then settles; Undo plays it back. Classes that end up overlapping split the row into lanes and slide into them. The popover turns into a small form for the new time ("Move today's class…"), with an overlap warning. Only a change of time triggers it; nothing under reduced motion | Motion `layout="position"` with `layoutDependency` on the time (spring `settle`), `useAnimate` keyframes for the lift | `timeline-strip.tsx`, `ribbon-popover.tsx`, `lib/schedule/changes.ts` |
| Day ⇄ Week pill slides | `layoutId` in `Segmented` | `components/ui/segmented.tsx` |
| **Instrument** (V2 stage 2): a 24-hour ring, noon at the top. Sky band (day, twilight, night from `solarTimes`), hour ticks, class arcs (buttons, same popovers), deadline diamonds, the nearest exam as an arc that shrinks as it nears, the sun or moon at the real time, and a serif clock in the centre. After the entrance the sun settles to each new minute (`settle` spring, transform only) and the clock rolls a digit; nothing else moves | SVG, Motion `pathLength`, rotate on a group; `RollingNumber fixedWidth` (digit drums: a 0–9 column per digit, `transform` only; stage 12) | `instrument.tsx`, `lib/today/instrument-geometry.ts` |
| **Register**: a row unfolds in place (units, next class, exam, last studied, Resume); the glyph ring and the thin progress line fill to the subject's coverage; hover shows a seeded topographic contour at 10% | Motion height spring, `pathLength`, `scaleX`; CSS opacity | `subject-deck.tsx`, `contour.tsx` |
| **Row → subject page morph** (the row's header grows into the page header) | React `<ViewTransition name="subject-<id>" share="morph">` | `subject-deck.tsx`, `subject-screen.tsx` |
| **Linked highlighting**: hover/focus a subject and every other subject's element recedes to 45% while the matches are ringed in the subject's colour | One Zustand store + one DOM write; CSS opacity 150 ms | `lib/today/focus.ts`, `linked.tsx`, `globals.css` |
| **Ledger**: filter pill with live counts; a deadline's check draws itself, the row closes the gap, Undo for 6 s; the row opens a details popover with Edit | `pathLength`, `AnimatePresence` + `layout`, Radix Popover | `deadline-list.tsx`, `exam-rail.tsx` |
| **Theme toggle**: the sun and moon morph; the new theme grows out of the button as a circle (450 ms). Instant under reduced motion or when the browser can't | View Transitions API, `clip-path` on `::view-transition-new(root)` | `components/shell/theme-toggle.tsx`, `globals.css` |
| Shortcuts sheet (`?`) | Radix Dialog, `.popover-content` | `components/shell/shortcuts.tsx` |
| Skeleton shimmer while loading | CSS transform on `::after` | `globals.css` (`sheen`) |

*Removed:* the orbiting Border Beam and the breathing glow on the current class (the elapsed fill replaces it and ends with the class).

### Pulse (every screen; 11, video 2)
| Animation | How | File |
|---|---|---|
| Glance list opens on hover/focus/tap, as its own absolutely positioned panel (full-width under the header on phones); the capsule itself never animates its size (V2 stage 3: `layout` removed, it thrashed frames). Since 3M it grows out of the capsule (scale 0.96 → 1 from its top edge) and its rows arrive with the list stagger | `AnimatePresence`, `springs.panel`, `StaggerList` | `components/pulse/pulse.tsx` |
| Countdown ring depletes | Motion `pathLength` | `pulse.tsx` (`Ring`) |
| Nudge drops from the top (6 s) | `AnimatePresence`, y −6 → 0 | `pulse.tsx` |
| Interrupt sheet (exam morning, alarms) | the shared dialog motion (`useSurface("dialog")`) | `interrupt-sheet.tsx` |
| Minutes tick over, inside a fixed-width box (`Until fixed`) so the capsule never re-measures | `RollingNumber fixedWidth` (digit drums, transform only; stage 12) | `pulse-parts.tsx` |

### Subjects and Subject space (14, 15, 38, video 2)
| Animation | How | File |
|---|---|---|
| **Card → page morph** (card grows into the header, 400 ms; the chip and the title fly on their own inside it, and the page behind slides in from the right) | React `<ViewTransition name="subject-<id>" share="morph">`, plus `subject-<id>-chip` / `-title` | `subjects-screen.tsx`, `subject-deck.tsx`, `subject-screen.tsx`, `editable-text.tsx`; CSS in `globals.css` |
| Subject cards arrive with the list stagger after the skeleton | `StaggerList` / `StaggerItem` (inside the dnd-kit `li`, which owns its own transform) | `subjects-screen.tsx` |
| Drag and drop of PDFs/units/cards, lift + shadow | dnd-kit (not Motion) with Motion `layout` on cards | `materials-board.tsx`, `material-card.tsx` |
| Fresh upload pulses its outline 3× (steady under reduced motion) | Motion repeat | `material-card.tsx` |
| Thumbnail blur-to-sharp when it arrives | CSS transition | `material-card.tsx` |
| Hold-to-delete a subject (1 s fill) | Ported Motion UI pattern | `components/ui/hold-to-confirm.tsx` |

### Study Mode (16–21, video 2). Deliberately nearly still
| Animation | How | File |
|---|---|---|
| **Entering Study: lights going down.** The page dims to plain paper (180 ms), then Study fades up (220 ms); leaving reverses it. No slide. (Replaced the 450 ms card → full-screen morph in V2 stage 3M: calmer, the same from every entry point, and inside rule 9's 400 ms.) | route move `study-in` / `study-out`; `<html data-study>` makes the desk plain paper | `lib/route-motion.ts`, `study-screen.tsx`, `globals.css` |
| Top bar slides away after 2 s, returns on pointer/key | Motion spring | `study-top-bar.tsx` |
| Nudge drops over the **notes** pane only | Motion | `study-presence.tsx` |
| Pulse dot glance | Motion | `study-presence.tsx` |
| PDF page first paint eases in (120 ms) | CSS keyframe `pdf-canvas-in` | `globals.css`, `pdf-page.tsx` |
| Page outline when a ↗p.37 anchor lands | CSS transition | `pdf-page.tsx` |
| Divider, layout switch (⌘\) | `react-resizable-panels`, no Motion | `study-screen.tsx` |
| *No ambient motion, no Border Beam, no breathing.* | rule | n/a |

### Subject notes page (V2 stage 5)
| Animation | How | File |
|---|---|---|
| Subject title morphs from the subject page header into the notes page heading | React `<ViewTransition>` shared name `subjectTitleName` | `subject-notes-screen.tsx` |
| "PDFs in this subject" rows arrive with the list stagger | `StaggerList` / `StaggerItem` | `subject-notes-screen.tsx` |
| "/" and "@" menus grow out of the caret (160 ms in) | CSS `.surface-pop` (the same as every popover); none with reduced motion | `notes-editor.tsx`, `globals.css` |
| Opening an anchor: the usual Study entry (page dims, Study fades up) and the page outline when it lands | existing route move + `pdf-page.tsx` flash | `study-screen.tsx` |

### Notes drawer (V2 stage 6)
| Animation | How | File |
|---|---|---|
| Drawer slides in from the right edge on `panel`, out at 70% (opacity rides along; reduced motion: 120 ms fade) | Motion, `surfaceMotion.drawer` in `lib/surfaces.ts`; no transform at rest (`transformTemplate`) | `notes-drawer.tsx` |
| Leaving PDF only removes the drawer at once, no exit | `AnimatePresence` unmounted with the layout | `study-screen.tsx` |

### PDF search (V2 stage 7)
| Animation | How | File |
|---|---|---|
| The bar opens out of the magnifier (phones: the ⋯ button): a clip-path reveal from the button's edges on `panel`, closing back into it at 70%; nothing around it moves. Reduced motion: 180 ms fade | `useAnimate` + `usePresence` | `pdf-find-bar.tsx` |
| A 2 px line along the bar's bottom edge while pages are still being read, driven only by real progress (`tweens.scan` glides between reports) | Motion `scaleX` | `pdf-find-bar.tsx` |
| "3 of 41" rolls | `RollingNumber` | `pdf-find-bar.tsx` |
| Matches fade in (160 ms) as each page's results arrive; the current match is stronger and gets one ring, scale 1.15 → 1 in 220 ms, replayed on every move; closing fades them all out in 150 ms. Reduced motion: no fade-in, no ring travel | CSS keyframes `pdf-find-in` / `pdf-find-ring`, `.pdf-find[data-fading]` | `globals.css`, `pdf-page.tsx` |
| Enter / Shift+Enter scroll smoothly to a match within three screens, jump when further or with reduced motion | `scrollTo({ behavior })` | `pdf-viewer.tsx` |

### ⌘K over PDF text (V2 stage 7b)
| Animation | How | File |
|---|---|---|
| "In your PDFs" rows join the palette's existing choreography (the sliding selection pill) | `layoutId="cmdk-highlight"` | `command-palette.tsx` |
| Choosing a hit: the row's title flies into Study's top bar while the page changes; the palette hides in the same frame | React `<ViewTransition share="morph-text">`, named `studyTitleName(id)` on the selected row, on the top bar and on its loading twin | `command-palette.tsx`, `study-top-bar.tsx` |
| The page opens on the hit, which gets the ⌘F ring (scale 1.15 → 1, 220 ms) | the stage 7 find, opened with the hit's words | `study-screen.tsx` |

### Thumbnail rail (V2 stage 8)
| Animation | How | File |
|---|---|---|
| The rail slides in from the left on `panel`, out at 70% (reduced motion: 120 ms fade) | `surfaceMotion.rail` (`useSurface("rail")`) | `thumb-rail.tsx`, `lib/surfaces.ts` |
| The PDF column moves aside: re-laid out once, played back as a FLIP (scale + shift) on `panel`; skipped with reduced motion or when zoomed wider than the pane | Motion `animate()` on the column's content | `pdf-viewer.tsx` |
| A thumbnail fades in (160 ms) over its still placeholder when drawn | CSS `.thumb-img img[data-loaded]` | `globals.css` |
| The current-page outline glides between thumbnails as you read | `layoutId` + `layoutScroll` on the rail, `springs.settle` | `thumb-rail.tsx` |
| Hover lifts a thumbnail to 1.03 (pointer devices, not with reduced motion) | CSS transform, 150 ms | `globals.css` |

### Four-corner alignment (V2 stage 9)
| Animation | How | File |
|---|---|---|
| Aligning starts: the four corner dots pop out of the photo's centre, staggered 40 ms (reduced motion: 120 ms fade) | Motion `initial` offset to the centre, `springs.snappy` | `trace-layer.tsx` |
| While dragging, the grid's column and hour lines draw in over the photo, then fade when you let go | `pathLength` 0 → 1 in 300 ms on each line | `trace-layer.tsx` |
| A corner reaching a grid intersection is pulled onto it on a spring, and its dot dips (scale 0.82 → 1) | corners as motion values, `springs.settle`; the dip is a stiff spring | `trace-layer.tsx` |
| Zoom, nudges, reset and letting go settle on the same spring; the matrix is recomputed each frame (one 8×8 solve) | `frame.render` on motion-value changes | `trace-layer.tsx` |

### Calendar import (V2 stage 10)
| Animation | How | File |
|---|---|---|
| The drop zone's dashed border marches only while a file is held over it, and stops on drop (none with reduced motion) | SVG `stroke-dashoffset` keyframes on `.ics-drop[data-over]` | `ics-import.tsx`, `globals.css` |
| Reading the file flips the card into "Found N weekly classes" | `AnimatePresence mode="wait"`, rotateX −90° out (140 ms) / 90° → 0 in on a spring (reduced motion: fade) | `ics-import.tsx` |
| The review rows cascade in | opacity + y 8 px, 35 ms stagger (max 8) | `review-table.tsx` |
| Leaving a row out draws a line through its day and title; ticking it back draws it away | `scaleX` 0 ↔ 1 from the left, 280 ms | `review-table.tsx` |
| Confirming: each ticked row flies into its new slot in the week | a manual view transition; the row and its slot share `slot-fly-<id>` only for that moment, `.slot-fly` group 460 ms out-expo (skipped with reduced motion) | `ics-import.tsx`, `week-editor.tsx`, `globals.css` |

### Reading a photo (V2 stage 11)
| Animation | How | File |
|---|---|---|
| A soft scan line (a glowing rule with a tinted wake above it) sweeps the aligned photo; its position is the OCR's real recognition progress, never a timer. It sits on the photo's plane, so it follows the photo's perspective (none with reduced motion) | `tweens.scan` between progress reports, inside a box carrying the photo's `matrix3d` | `photo-reader.tsx`, `trace-layer.tsx` |
| "Reading… 64%" rolls; a thin bar follows the same progress | `RollingNumber`; `scaleX` on `tweens.scan` | `photo-reader.tsx` |
| Each word found draws a box round itself on the photo (a quad, in perspective): accent for words that made a class, faint for the rest | `pathLength` 0 → 1, 320 ms, 12 ms stagger (max 24) | `photo-reader.tsx` |
| The boxes fly into their rows of the review table as the rows cascade in; words that made no class fade where they are | FLIP: fixed copies at the boxes' places travel to the rows' titles (`springs.smooth`, translate + scale), fading as they land; the rows use the review table's stagger (skipped with reduced motion) | `photo-reader.tsx` |
| A missing language file shakes the "Read the photo" button once (3 × 4 px) beside the error text (no shake with reduced motion) | Motion `animate` x keyframes, 420 ms | `week-editor.tsx` |
| Confirming flies the rows into their slots, as for the calendar import | shared `useReviewCommit` | `review-commit.tsx` |

### Schedule (22–31, 37)
| Animation | How | File |
|---|---|---|
| Tabs (Week / Exams / Deadlines / Semester) pill slides | `Segmented` `layoutId` | `schedule-screen.tsx` |
| Dialogs: a bottom sheet sliding up on phones, scale 0.97 → 1 above 640 px | `useSurface("adaptive")` | `components/schedule/form-ui.tsx` |
| Exam and deadline lists arrive with the stagger | `StaggerList` | `exams-panel.tsx`, `deadlines-panel.tsx` |
| **Changes** (V2 stage 4, under the week): skipped, moved and extra classes arrive with the stagger; Undo / Remove fades a row out in 120 ms | `StaggerList` + `AnimatePresence` | `changes-list.tsx` |
| Painting, moving, resizing a class | Direct manipulation, no animation on purpose | `week-editor.tsx` |
| Ghost week (static dashed outlines) | CSS | `week-editor.tsx` |

### Global (32–35)
| Animation | How | File |
|---|---|---|
| **Route changes** (V2 stage 3M): deeper slides in from the right, back from the left, the tabs crossfade, Study dims; header and phone dock stay put | React `<ViewTransition>` per page + WAAPI on the snapshots | `components/shell/route-view.tsx`, `lib/route-motion.ts` |
| **Background layer**: a 1 px dot lattice (24 px) on the desk, two faint static rings behind Today's dial; none in Study | CSS `radial-gradient` on `<body>`; an SVG behind the dial | `globals.css`, `components/today/dial-rings.tsx` |
| Menus, popovers and tooltips grow from their trigger and shrink away | CSS `.surface-pop` / `.surface-tip` on Radix contents | `globals.css` |
| **⌘K palette**: scale in from its top edge; the selection highlight is one shared element sliding between rows | `useSurface("dialog")`; ported Motion UI "command-palette" on cmdk + Radix: `layoutId="cmdk-highlight"` | `components/shell/command-palette.tsx` |
| Header nav pill slides between pages | `layoutId` | `components/shell/app-shell.tsx` |
| Header/bottom bar hide on onboarding and drop in on reveal | Motion y + opacity | `app-shell.tsx` |
| Backup dialog, shortcuts sheet | `useSurface` (adaptive / dialog) | `backup-dialog.tsx`, `shortcuts.tsx` |

## Where the UI feels least finished (good targets for the polish round)

*Status 2026-11-21: items 1 to 3, 6 and 7 below were addressed by the Almanac redesign (`docs/redesign/`, `docs/DECISIONS.md`): richer Register rows, an entrance, the serif across Today, a characterful light theme. Items 4 and 5 (Subject space, Schedule) were only made responsive and accessible.*

1. **Today's visual hierarchy.** The hero banner and the timeline are strong; the subject deck cards with "No materials yet" are flat and repetitive; the right column (Exams / Deadlines) feels like a list, not a dashboard. Ideas: richer subject cards (next class, progress, last studied), a weekly rhythm strip, better use of the empty space under the greeting.
2. **Today's entrance.** Only the countdown rolls and the beam orbits. Cards could stagger in on first load (use `STAGGER_MS`), and the deck could react to hover.
3. **Typography moments.** The serif greeting is lovely; no other screen reuses it. Onboarding headlines could use Motion+ split-text / Typewriter (listed as candidates in `docs/MOTION.md`).
4. **Subject space.** Header morph is good; the board below is static. Drop targets could glow, units could expand/collapse with a height spring.
5. **Schedule.** Functional, plain. A "now" line on the week grid, hover previews, and a small settle animation when a class lands would help.
6. **Empty states** (36–39): calm but quiet. A single gentle illustration/ghost interaction per screen.
7. **Light theme** (12, 21, 31, 39) is correct but less characterful than dark.

## Motion+ pieces not used yet (candidates, from docs/MOTION.md)

Typewriter (onboarding arrival line), split-text for onboarding headlines (now used on Today's greeting), Magnetic pull for the "Begin" button (now used on Today's Revise button), Swipe actions (deadline → done, mobile), Sparkline (weekly study time), `AnimateView` (we use React's native view transitions instead), Toast stack with Undo, Sheet (drag-to-dismiss for notes in PDF-only layout). **Rejected on purpose:** Confetti, Cursor, Tilt, page curtains, Ticker, Carousel, ScrambleText, parallax sections.

## How to ask for changes

Point at a screenshot number and a feeling ("14: subject cards feel flat, make them richer"). Keep to the house rules above (one attention effect per screen, nothing ambient in Study Mode, reduced-motion path for everything). After changes, `npm run build` and `npm run e2e` still must pass; `npm run shots` refreshes the gallery.

## Audit and polish (V2 stage 12)

| What | How | Where |
|---|---|---|
| Fixed-width numbers (the centre clock, the Pulse's minutes, the landing's exam countdowns and page counter) roll as **digit drums**: each digit a 0–9 column sliding on `y`, clipped to one line, an invisible "0" holding width and baseline. Replaces `AnimateNumber`'s width/layout animations there (MotionScore: Today A → S). Reduced motion: the digit changes at once | Motion `y` (transform) with the `ROLL.y` spring; `clip-path: inset(0)` | `components/motion/rolling-number.tsx` (`DigitDrum`) |
| No new motion otherwise. Route changes stay instant under Cadence's own Reduce motion setting as well as the OS one (e2e) | — | `e2e/motion.spec.ts` |

