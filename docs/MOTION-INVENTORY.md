# Cadence: every animation, where it lives, and where Motion+ really comes in

Written 2026-11-17 for the UI/UX polish round. Pair it with the screenshots and recordings in `docs/gallery/` (see `docs/gallery/README.md`). Regenerate them any time with `npm run shots` (production server on :3101 first).

## The honest picture: three sources, one of them Motion+

| Source | What it is | Cost |
|---|---|---|
| **Motion+ (paid)** | `motion-plus` package, always through `components/motion/`: `AnimateNumber` → `RollingNumber` (countdowns, minutes, %), `AnimateText` → `RevealText` (the Today greeting), `useMagneticPull` → `useMagnetic` (the Revise button). | Your licence |
| **Motion (free)** `motion/react` | Springs, `layout`/`layoutId`, `AnimatePresence`, `useInView`, `pathLength`. Most animation in the app. | Free |
| **Motion UI patterns (ported by hand)** | Border Beam (retired from Today), Hold-to-confirm, Segmented toggle, Command palette choreography. Rebuilt on Cadence tokens from Motion UI's source; the `@motion/ui-theme` package is deliberately NOT installed. | Reference only |
| **React native view transitions** | `<ViewTransition share="morph">` for card → page shared-element morphs (Next 16). Not Motion. | Free |
| **Plain CSS** | Skeleton sheen, PDF page fade-in. | Free |

So when you say "add animations later through Motion+": the big untapped Motion+ catalogue (Typewriter, split/stagger text, Magnetic, Carousel-style pieces, `AnimateView`, Cursor, etc.) is mostly not in the app yet. Candidates are listed at the bottom.

## Motion language (`lib/motion.ts`)

- **Springs (anything you touch):** `snappy` 420/32 (buttons, chips, toggles), `smooth` 260/30 (cards, panels, Pulse), `gentle` 160/24 (onboarding flights, hero).
- **Tweens (things the system does):** micro 130 ms, ui 240 ms, screen 400 ms, hero 900 ms, ambient 4 s. Exits run at 0.7× enters. Stagger 35 ms, max 8 items.
- **Reduced motion:** `useTransition()` swaps any spring for a 120 ms opacity fade; `useMotionAllowed()` gates loops. OS setting or the in-app toggle both work. View transitions collapse to ~0 ms in CSS.
- **House rules (docs/MOTION.md):** one attention effect per screen; no ambient motion in Study Mode; animate transform/opacity only; no layout shift from an animation.

## Inventory by screen

(Screenshot numbers refer to `docs/gallery/`.)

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
| Day ⇄ Week pill slides | `layoutId` in `Segmented` | `components/ui/segmented.tsx` |
| **Instrument** (V2 stage 2): a 24-hour ring, noon at the top. Sky band (day, twilight, night from `solarTimes`), hour ticks, class arcs (buttons, same popovers), deadline diamonds, the nearest exam as an arc that shrinks as it nears, the sun or moon at the real time, and a serif clock in the centre. After the entrance the sun settles to each new minute (`settle` spring, transform only) and the clock rolls a digit; nothing else moves | SVG, Motion `pathLength`, rotate on a group; `RollingNumber fixedWidth` | `instrument.tsx`, `lib/today/instrument-geometry.ts` |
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
| Glance list opens on hover/focus/tap, as its own absolutely positioned panel (full-width under the header on phones); the capsule itself never animates its size (V2 stage 3: `layout` removed, it thrashed frames) | `AnimatePresence`, opacity + y −6 → 0, spring `smooth` | `components/pulse/pulse.tsx` |
| Countdown ring depletes | Motion `pathLength` | `pulse.tsx` (`Ring`) |
| Nudge drops from the top (6 s) | `AnimatePresence`, y −6 → 0 | `pulse.tsx` |
| Interrupt sheet (exam morning, alarms) | `AnimatePresence`, scale/y spring | `interrupt-sheet.tsx` |
| Minutes tick over, inside a fixed-width box (`Until fixed`) so the capsule never re-measures | **Motion+ `AnimateNumber`** (`RollingNumber fixedWidth`) | `pulse-parts.tsx` |

### Subjects and Subject space (14, 15, 38, video 2)
| Animation | How | File |
|---|---|---|
| **Card → page morph** (card grows into the header, 450 ms) | React `<ViewTransition name="subject-<id>" share="morph">` | `subjects-screen.tsx`, `subject-screen.tsx`; CSS in `globals.css` |
| Drag and drop of PDFs/units/cards, lift + shadow | dnd-kit (not Motion) with Motion `layout` on cards | `materials-board.tsx`, `material-card.tsx` |
| Fresh upload pulses its outline 3× (steady under reduced motion) | Motion repeat | `material-card.tsx` |
| Thumbnail blur-to-sharp when it arrives | CSS transition | `material-card.tsx` |
| Hold-to-delete a subject (1 s fill) | Ported Motion UI pattern | `components/ui/hold-to-confirm.tsx` |

### Study Mode (16–21, video 2). Deliberately nearly still
| Animation | How | File |
|---|---|---|
| **Material card → full-screen morph** (and back) | React `<ViewTransition name="material-<id>">` (measured 450 ms both ways) | `study-screen.tsx`, `material-card.tsx` |
| Top bar slides away after 2 s, returns on pointer/key | Motion spring | `study-top-bar.tsx` |
| Nudge drops over the **notes** pane only | Motion | `study-presence.tsx` |
| Pulse dot glance | Motion | `study-presence.tsx` |
| PDF page first paint eases in (120 ms) | CSS keyframe `pdf-canvas-in` | `globals.css`, `pdf-page.tsx` |
| Page outline when a ↗p.37 anchor lands | CSS transition | `pdf-page.tsx` |
| Divider, layout switch (⌘\) | `react-resizable-panels`, no Motion | `study-screen.tsx` |
| *No ambient motion, no Border Beam, no breathing.* | rule | n/a |

### Schedule (22–31, 37)
| Animation | How | File |
|---|---|---|
| Tabs (Week / Exams / Deadlines / Semester) pill slides | `Segmented` `layoutId` | `schedule-screen.tsx` |
| Dialogs rise + fade (bottom sheet on phones) | `AnimatePresence` | `components/schedule/form-ui.tsx` |
| Painting, moving, resizing a class | Direct manipulation, no animation on purpose | `week-editor.tsx` |
| Ghost week (static dashed outlines) | CSS | `week-editor.tsx` |

### Global (32–35)
| Animation | How | File |
|---|---|---|
| **⌘K palette**: scale/fade in; the selection highlight is one shared element sliding between rows | Ported Motion UI "command-palette" on cmdk + Radix: `layoutId="cmdk-highlight"` | `components/shell/command-palette.tsx` |
| Header nav pill slides between pages | `layoutId` | `components/shell/app-shell.tsx` |
| Header/bottom bar hide on onboarding and drop in on reveal | Motion y + opacity | `app-shell.tsx` |
| Backup dialog | `AnimatePresence` | `backup-dialog.tsx` |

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
