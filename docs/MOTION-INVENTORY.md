# Cadence: every animation, where it lives, and where Motion+ really comes in

Written 2026-11-17 for the UI/UX polish round. Pair it with the screenshots and recordings in `docs/gallery/` (see `docs/gallery/README.md`). Regenerate them any time with `npm run shots` (production server on :3101 first).

## The honest picture: three sources, one of them Motion+

| Source | What it is | Cost |
|---|---|---|
| **Motion+ (paid)** | `motion-plus` package. **Only `AnimateNumber` is used**, wrapped as `RollingNumber` in `components/motion/rolling-number.tsx`. | Your licence |
| **Motion (free)** `motion/react` | Springs, `layout`/`layoutId`, `AnimatePresence`, `useInView`, `pathLength`. Most animation in the app. | Free |
| **Motion UI patterns (ported by hand)** | Border Beam, Hold-to-confirm, Segmented toggle, Command palette choreography. Rebuilt on Cadence tokens from Motion UI's source; the `@motion/ui-theme` package is deliberately NOT installed. | Reference only |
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

### Today (10–13, 36, 39)
| Animation | How | File |
|---|---|---|
| **Exam countdown digits roll** (03d 05h) | **Motion+ `AnimateNumber`** via `RollingNumber` (spring 0.45 s, bounce 0.15, layout 0.3 s) | `components/motion/rolling-number.tsx`, used in `exam-countdown.tsx`, `pulse-parts.tsx` |
| **Border Beam** orbiting the nearest exam banner (≤ 7 days only; paused off-screen) | Ported Motion UI pattern: conic-gradient + `useInView` + infinite loop | `components/motion/border-beam.tsx`, `exam-hero.tsx` |
| Exam banner appears; page glides down/up (`layout="position"`, `popLayout`) | Motion layout | `today-view.tsx`, `exam-rail.tsx` |
| Timeline: Now line, breathing glow on the class in progress, shared highlight on Day/Week | Motion loops gated by `useInView` + `layoutId` | `timeline-strip.tsx` |
| Day / Week toggle pill slides | `layoutId` in `Segmented` | `components/ui/segmented.tsx` |
| Subject deck: coverage ring fills | Motion `pathLength` | `subject-deck.tsx`, `glyphs.tsx` |
| Deadline tick → strike-through → row closes the gap → "Undo" | `AnimatePresence` + `layout` | `deadline-list.tsx` |
| Skeleton shimmer while loading | CSS transform on `::after` (compositor-only) | `app/globals.css` (`sheen`) |

### Pulse (every screen; 11, video 2)
| Animation | How | File |
|---|---|---|
| Capsule grows to the Glance list on hover/focus | Motion `layout` spring `smooth` | `components/pulse/pulse.tsx` |
| Countdown ring depletes | Motion `pathLength` | `pulse.tsx` (`Ring`) |
| Nudge drops from the top (6 s) | `AnimatePresence`, y −6 → 0 | `pulse.tsx` |
| Interrupt sheet (exam morning, alarms) | `AnimatePresence`, scale/y spring | `interrupt-sheet.tsx` |
| Minutes tick over | **Motion+ `AnimateNumber`** (`RollingNumber`) | `pulse-parts.tsx` |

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

1. **Today's visual hierarchy.** The hero banner and the timeline are strong; the subject deck cards with "No materials yet" are flat and repetitive; the right column (Exams / Deadlines) feels like a list, not a dashboard. Ideas: richer subject cards (next class, progress, last studied), a weekly rhythm strip, better use of the empty space under the greeting.
2. **Today's entrance.** Only the countdown rolls and the beam orbits. Cards could stagger in on first load (use `STAGGER_MS`), and the deck could react to hover.
3. **Typography moments.** The serif greeting is lovely; no other screen reuses it. Onboarding headlines could use Motion+ split-text / Typewriter (listed as candidates in `docs/MOTION.md`).
4. **Subject space.** Header morph is good; the board below is static. Drop targets could glow, units could expand/collapse with a height spring.
5. **Schedule.** Functional, plain. A "now" line on the week grid, hover previews, and a small settle animation when a class lands would help.
6. **Empty states** (36–39): calm but quiet. A single gentle illustration/ghost interaction per screen.
7. **Light theme** (12, 21, 31, 39) is correct but less characterful than dark.

## Motion+ pieces not used yet (candidates, from docs/MOTION.md)

Typewriter (onboarding arrival line), split-text / stagger reveal (headlines), Magnetic pull (the single "Begin" button), Swipe actions (deadline → done, mobile), Sparkline (weekly study time), `AnimateView` (we use React's native view transitions instead), Toast stack with Undo, Sheet (drag-to-dismiss for notes in PDF-only layout). **Rejected on purpose:** Confetti, Cursor, Tilt, page curtains, Ticker, Carousel, ScrambleText, parallax sections.

## How to ask for changes

Point at a screenshot number and a feeling ("14: subject cards feel flat, make them richer"). Keep to the house rules above (one attention effect per screen, nothing ambient in Study Mode, reduced-motion path for everything). After changes, `npm run build` and `npm run e2e` still must pass; `npm run shots` refreshes the gallery.
