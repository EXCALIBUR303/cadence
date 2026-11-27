#!/usr/bin/env python3
"""Builds docs/reference/index.html and REFERENCE.md from one data structure.
Run:  python3 docs/reference/build_reference.py   (media is made by e2e-shots/reference.spec.ts)"""
import html, os

HERE = os.path.dirname(os.path.abspath(__file__))
S = "media/shots/"
G = "media/gallery/"
V = "media/video/"

# ───────────────────────── content ─────────────────────────
INTRO = [
    "Cadence is a local-first semester companion for students: Today (a live dashboard), Subjects (PDF library), Schedule (Calendar in Week and Month, exams, deadlines), Analytics, the Pulse inbox, Focus mode, and Study Mode (PDF + notes). Version 3 adds a dark sidebar shell, bento tiles on Today, and real-data charts. Everything lives on the device; nothing is uploaded.",
    "Identity: **The Almanac**. Warm paper and ink, hairline rules instead of boxes, engraved line art that carries data (the 24-hour dial), measured-time instruments (ticks, a Now bookmark), and quiet motion that settles like paper on a desk. Study Mode stays still; Today never loops.",
    "This pack is a reference for the next UI/UX version: what every screen looks like (light and dark, desktop and phone), the exact tokens, the motion language, every interaction with a short recording, and the libraries behind each effect.",
]

HOW = [
    "Open **index.html** in a browser for the visual version (videos play inline). **REFERENCE.md** is the same content as text, for pasting into a prompt.",
    "To point at something, use the file name: e.g. `screen-today-dark-phone`, `closeup-ribbon-popover`, `v05-today-move-class-theme`. Say what you want to feel different (\"the register rows feel flat\"), not how to build it.",
    "Rules that must survive the next version are listed under **Keep / constraints** at the end.",
]

# Screen atlas: (id, title, blurb, file stem with -{theme}-{device}, notes)
SCREENS = [
    ("today", "Today", "The dashboard. Greeting in Newsreader, the 24-hour dial (the Instrument), the next-exam card with a rolling countdown and unit ticks, the Ribbon timeline (Day / Week), the Register of subjects, and the Ledger of exams and deadlines. Exam season warms the CTA (terracotta) instead of adding alarms.", "screen-today"),
    ("subjects", "Subjects", "A grid of subject cards (pigment stripe, glyph ring, coverage). Cards morph into the subject page with a shared-element transition.", "screen-subjects"),
    ("subject", "Subject space", "Units and PDFs on a drag-and-drop board (dnd-kit), upload with thumbnail blur-in, hold-to-delete for destructive actions.", "screen-subject"),
    ("notes", "Subject notes", "A rich-text page per subject (Tiptap): `/` commands, `@p` page anchors that jump back into a PDF, math via KaTeX.", "screen-subject-notes"),
    ("sched-week", "Schedule: Week", "Weekly grid. Drag to paint a class, tap to choose its subject, tick days to repeat. Import a calendar file, or trace a timetable photo.", "screen-schedule-week"),
    ("sched-month", "Schedule: Month (V3)", "Calendar tab, Month view: six Monday-first weeks, a dot per class in the subject's colour, red diamonds for exams, ticks for deadlines. A click opens the day in Week; Enter or a long press opens a day popover.", "screen-schedule-month"),
    ("sched-exams", "Schedule: Exams", "Exam list with the stagger arrival; add-exam dialog (sheet on phones).", "screen-schedule-exams"),
    ("sched-deadlines", "Schedule: Deadlines", "Deadlines with check-off, filters and Undo.", "screen-schedule-deadlines"),
    ("sched-sem", "Schedule: Semester", "Semester dates, alternating A/B weeks, holidays.", "screen-schedule-semester"),
    ("today-day", "Today, another day (V3)", "`/today?date=`: a read-only day with a banner, the stepper in the top bar, and that day's classes, tasks and exams. Nothing can be changed from another day.", "screen-today-another-day"),
    ("analytics", "Analytics (V3)", "`/progress`: the semester ring, subject progress ordered by nearest exam, units, exam readiness, weekly activity, the consistency grid and deadline load. Every chart has a table view; empty data shows an empty state, never zeros.", "screen-analytics"),
    ("pulse", "Pulse inbox (V3)", "`/pulse`: Now, Held during focus, Later today and Earlier, from the reminder engine. Mark done, Skipping and Snooze are the real actions.", "screen-pulse"),
    ("inbox", "The bell (V3)", "The same inbox as a popover from the top bar's bell, with an unseen count that clears when it is opened.", "screen-inbox-popover"),
    ("focus", "Focus mode (V3)", "`/focus`: a large dial that counts down a 25-minute block, a four-block session track, and a subject picker. The shell steps aside; the same timer runs in Today's Focus tile and Study.", "screen-focus"),
    ("study", "Study Mode", "PDF and notes side by side (split / PDF only / notes only). Paper-coloured desk, auto-hiding top bar, focus timer, find, thumbnail rail, notes drawer. Deliberately nearly still.", "screen-study"),
]
THEMES = [("light", "desktop"), ("dark", "desktop"), ("light", "phone"), ("dark", "phone")]

LANDING = [
    ("landing-day-desktop", "Landing /welcome, by day (desktop), eight scroll stops. Painted in the visitor's own Auto palette for right now.", 8),
    ("landing-night-desktop", "The same page at 22:00 (desktop).", 8),
    ("landing-day-phone", "Landing on a phone, by day.", 8),
]

ONBOARDING = [
    ("01-onboarding-arrival", "Arrival"), ("02-onboarding-name", "Name"), ("03-onboarding-field", "Field of study"),
    ("04-onboarding-branch", "Branch"), ("05-onboarding-year", "Year"), ("06-onboarding-subjects", "Subjects"),
    ("07-onboarding-timetable", "Timetable choice"), ("08-onboarding-assembly-midway", "Assembly: the real Today flies in"),
    ("09-today-after-onboarding", "Today, after onboarding"),
]

GALLERY_MORE = [
    ("10-today-exam-season", "Today in exam season (dark)"), ("11-today-pulse-glance", "Pulse glance open (dark)"),
    ("16-study-selection-toolbar", "Study: text selection toolbar"), ("17-study-split", "Study: split layout"),
    ("18-study-focus-timer-running", "Study: focus timer running"), ("19-study-pdf-only", "Study: PDF only"),
    ("20-study-notes-only", "Study: notes only"), ("22-schedule-paint-panel", "Schedule: add-class panel after painting"),
    ("23-schedule-week", "Schedule: a painted week"), ("24-schedule-trace-align", "Schedule: photo trace, aligning"),
    ("26-schedule-edit-panel", "Schedule: edit a class"), ("28-exam-dialog", "Add-exam dialog"),
    ("32-command-palette", "Command palette"), ("33-command-palette-search-notes", "Palette searching inside notes"),
    ("34-quick-add-deadline", "Quick add: deadline"), ("35-backup-dialog", "Backup / restore dialog"),
    ("36-today-fresh-empty", "Empty state: Today"), ("37-schedule-ghost-week", "Empty state: ghost week"),
    ("38-subjects-fresh", "Empty state: Subjects"), ("45-today-move-class", "Moving one class for one day"),
    ("46-study-notes-drawer", "Study: notes drawer"), ("47-study-find", "Study: find with the current-match ring"),
    ("48-study-thumbnail-rail", "Study: thumbnail rail"), ("50-schedule-ics-review", "Calendar import: review table"),
    ("51-schedule-four-corner-alignment", "Photo: four-corner alignment"), ("52-schedule-photo-suggestions", "Photo: words flown into suggestions"),
]

PALETTES = [("03h", "03:00, before dawn"), ("06h", "06:00, dawn"), ("08h", "08:00, morning"), ("12h", "12:00, noon"),
            ("17h", "17:00, golden hour"), ("19h", "19:00, dusk"), ("22h", "22:00, night")]

CLOSEUPS = [
    ("closeup-today-above-fold", "Today above the fold: masthead, Instrument, exam card, Ribbon"),
    ("closeup-instrument", "The Instrument: a 24-hour ring, noon at top. Sky band, hour ticks, class arcs, deadline diamonds, the exam as a shrinking arc, the sun at the real time, a serif clock"),
    ("closeup-ribbon", "The Ribbon: a measuring scale with a vermilion Now tab; the elapsed part of the current class fills as time passes"),
    ("closeup-ribbon-popover", "A class opens a popover: Skipping today, Move today's class, Open subject, Edit in Schedule"),
    ("closeup-move-class-form", "Move one class for one day, with overlap warning"),
    ("closeup-ribbon-week", "Ribbon, Week view"),
    ("closeup-linked-highlighting", "Linked highlighting: hover a subject and everything else recedes to 45% while its matches are ringed; the Register card shows its seeded contour texture"),
    ("closeup-register-row-open", "A Register row unfolds in place (units, next class, exam, last studied, Resume)"),
    ("closeup-pulse-glance", "Pulse glance: the status capsule grows a list (reminders, nudges)"),
    ("closeup-palette-open", "⌘K palette"), ("closeup-palette-search", "⌘K searching subjects, notes and PDF text"),
    ("closeup-shortcuts-sheet", "Shortcuts sheet (?)"), ("closeup-quick-add-menu", "Quick-add menu"),
    ("closeup-theme-reveal-midway", "Theme toggle: the new theme grows from the button as a circle (View Transitions + clip-path)"),
    ("closeup-theme-after", "…and after"),
]

VIDEOS = [
    ("v00a-onboarding-to-today", "Onboarding → Today assembly", ["Step slide ±28 px with the chips docking into the top bar (shared layoutId)", "Branch chips stagger in", "Finish: the overlay fades while the real Today flies in from the same elements"]),
    ("v00b-navigation-chain", "Navigation chain", ["Route changes: deeper slides in from the right, back from the left, tabs crossfade", "Subject card morphs into the subject page header", "Entering Study = lights going down (dim to paper, then fade up)", "Pulse glance and ⌘K at the end"]),
    ("v01-landing-scroll", "Landing page, scrolled start to finish", ["The dial draws itself; headline reveals word by word; one line typed once", "Scroll-linked: rings turn, class blocks settle into the week, exam digits roll to the real days, matches light up in the PDF section", "'Your sky': scroll scrubs the palette from before dawn to night while the sun then moon travel the dial", "Dots near the mouse brighten (canvas follows the pointer)"]),
    ("v02-landing-to-onboarding", "Landing → onboarding", ["'Start your semester' leans toward the pointer (magnetic pull, ≤ 6 px)", "The dial shrinks into onboarding's 'Cadence' wordmark (shared view-transition name)"]),
    ("v03-today-entrance", "Today's entrance and scroll reveals", ["Once per browser session, ~1.2 s: greeting by word, hour ticks and class arcs draw, the sun sweeps from midnight to now while the clock rolls up, the exam card rises while digits roll up", "Below the fold each section fades and rises 8 px once as it scrolls into view"]),
    ("v04-today-register-exam-ribbon", "Register, exam card, Ribbon", ["Hover a subject: linked highlighting across the page", "A row unfolds in place with its progress ring and line filling", "Exam card steps ‹ 1 of 2 › (also ← →), sliding in the direction of travel", "Day ⇄ Week pill slides (shared layoutId)"]),
    ("v05-today-move-class-theme", "Moving a class for one day; theme reveal", ["The popover turns into a small form; the block lifts 8 px, grows 3%, slides to its new time and settles; Undo plays it back", "Theme toggle: sun/moon morph and the new theme expands as a circle from the button"]),
    ("v06-pulse-palette-chords", "Pulse, ⌘K, shortcuts, G-chords", ["Pulse capsule opens as a panel growing from its top edge, rows staggered", "Palette: the selection highlight is one shared element sliding between rows", "? opens the sheet; G then S / C / T navigates"]),
    ("v07-study-notes-drawer-layouts", "Study: notes drawer and layouts", ["⌘J slides a notes drawer in from the right on the `panel` spring, exits at 70%", "⌘\\ cycles Split / PDF only / Notes only with no ambient motion"]),
    ("v08-study-find-rail-back", "Study: find, thumbnail rail, back", ["⌘F: the bar opens out of the magnifier (clip-path reveal); a 2 px line along its edge shows real page-reading progress; matches fade in and the current match gets one ring (1.15 → 1)", "⌥⌘T: the rail slides in from the left and the PDF column FLIPs aside; the current-page outline glides between thumbnails", "Back: Study fades out, the subject page returns"]),
    ("v09-schedule-paint-tabs", "Schedule: painting a week", ["Direct manipulation: drag to paint, no animation on purpose", "Dialog is a panel/sheet on the `panel` spring", "Tabs pill slides; lists arrive staggered"]),
    ("v10-schedule-import-calendar", "Schedule: calendar import", ["Dashed drop border marches only while a file is held over it", "Card flips to 'Found 3 weekly classes' (rotateX), rows cascade in", "Leaving a row out draws a strike-through; ticking it back erases it", "Confirm: each row flies into its slot in the week (manual view transition, `slot-fly-<id>`)"]),
    ("v11-schedule-photo-align-read", "Schedule: photo alignment and reading", ["Four corner dots pop out of the photo's centre (40 ms stagger)", "Dragging draws the grid lines over the photo; a corner reaching an intersection is pulled onto it and dips", "A scan line sweeps the photo in perspective, driven only by real OCR progress; word boxes draw; they fly into the review rows"]),
    ("v12-phone-tour", "Phone tour", ["Dock navigation, card → page morph, 16 px gutters, no horizontal scroll", "Sheets slide up from the bottom edge"]),
]

TOKENS_LIGHT = [("--bg", "oklch(0.975 0.012 80)", "the desk (parchment)"), ("--surface-1", "oklch(0.99 0.006 85)", "paper laid on the desk: cards"),
    ("--surface-2", "oklch(0.955 0.014 80)", "pressed / sunken"), ("--surface-3", "oklch(0.93 0.016 78)", "menus, popovers"),
    ("--text", "oklch(0.24 0.02 55)", "ink"), ("--text-muted", "oklch(0.45 0.02 60)", ""), ("--text-faint", "oklch(0.5 0.02 65)", "labels, AA"),
    ("--accent-iris", "oklch(0.5 0.13 275)", "default accent"), ("--accent-terracotta", "oklch(0.56 0.15 40)", "exam-season CTA"),
    ("--accent-rose", "oklch(0.52 0.14 355)", ""), ("--accent-teal", "oklch(0.5 0.08 195)", ""),
    ("--urgency-near", "oklch(0.51 0.11 70)", "ochre"), ("--urgency-now", "oklch(0.53 0.17 32)", "vermilion"), ("--danger", "oklch(0.5 0.2 25)", "")]
TOKENS_DARK = [("--bg", "oklch(0.17 0.012 60)", "the desk (lamplight)"), ("--surface-1", "oklch(0.205 0.012 60)", ""), ("--surface-2", "oklch(0.24 0.013 60)", ""),
    ("--surface-3", "oklch(0.275 0.014 60)", ""), ("--text", "oklch(0.94 0.012 80)", ""), ("--text-muted", "oklch(0.77 0.015 75)", ""), ("--text-faint", "oklch(0.66 0.015 70)", ""),
    ("--accent-iris", "oklch(0.74 0.12 275)", ""), ("--accent-terracotta", "oklch(0.74 0.13 45)", ""), ("--accent-rose", "oklch(0.76 0.12 355)", ""),
    ("--accent-teal", "oklch(0.77 0.09 190)", ""), ("--urgency-near", "oklch(0.8 0.13 78)", ""), ("--urgency-now", "oklch(0.72 0.16 35)", ""), ("--danger", "oklch(0.7 0.18 27)", "")]
SUBJECT_LIGHT = ["oklch(0.56 0.15 32)", "oklch(0.62 0.12 72)", "oklch(0.56 0.09 128)", "oklch(0.55 0.08 165)", "oklch(0.55 0.08 205)", "oklch(0.53 0.09 245)", "oklch(0.5 0.11 278)", "oklch(0.55 0.1 308)", "oklch(0.5 0.12 345)", "oklch(0.53 0.1 55)"]
SUBJECT_DARK = ["oklch(0.74 0.13 32)", "oklch(0.76 0.1 72)", "oklch(0.74 0.08 128)", "oklch(0.74 0.07 165)", "oklch(0.74 0.07 205)", "oklch(0.74 0.08 245)", "oklch(0.74 0.09 278)", "oklch(0.74 0.085 308)", "oklch(0.74 0.1 345)", "oklch(0.74 0.085 55)"]
SUBJECT_NAMES = ["vermilion", "ochre", "sage", "viridian", "teal", "slate", "indigo", "lavender", "plum", "sienna"]

TYPE_TABLE = [
    ("Display (greeting)", "Newsreader variable (OFL, self-hosted via @fontsource-variable/newsreader)", "56–68 px, wght ~420, −0.02em, line-height 0.98"),
    ("Section / row titles", "Newsreader", "18–28 px, wght 450–480"),
    ("Countdown numerals", "Newsreader lining tabular; units in Geist Mono", "72–84 px, wght 380; units 14 px"),
    ("Italic flourish", "Newsreader italic", "date line, empty-state captions only"),
    ("UI text", "Geist Sans", "15 / 13 px"),
    ("Labels, times, counts", "Geist Mono, uppercase, tracking 0.14em", "11–11.5 px; times 13 px tabular"),
    ("Scale", "1.25 ratio, 16 px base", "xs .75 · sm .875 · base 1 · lg 1.125 · xl 1.375 · 2xl 1.75 · 3xl 2.25 · 4xl 3 · 5xl 4 rem"),
]

SYSTEM_ROWS = [
    ("Radius", "chip 6 · card 10 · panel 14 · pill 999 px"),
    ("Elevation", "Dark: `0 8px 24px -12px` / `0 16px 48px -16px` black. Light: warm short soft paper shadows with a 1 px white inset highlight. Shadows only on level 2+. Depth through lightness, not glow."),
    ("Texture", "Static SVG feTurbulence grain (5–6%) under a 24 px 1 px dot lattice on the body; two faint static rings behind Today's dial. No runtime cost. None in Study."),
    ("Study paper", "`--paper #f4efe6`, `--paper-ink #1c1a17`, the same in both themes (the PDF is paper)."),
    ("Subject identity", "Ten pigments (below), matched lightness, softened chroma; each subject also gets a seeded procedural contour texture (no image assets)."),
    ("Focus", "2 px accent outline, offset 2 px, on `:focus-visible`."),
    ("Layout", "Max content 1240 px; desktop ≥ 1200, tablet 768–1199 (Register stacks, dial 160 px), phone < 768 (16 px gutters, dock navigation, no horizontal scroll)."),
    ("Themes", "Parchment (light, default for first visits), Lamplight (dark), and **Auto**: the palette follows the sun from the device's time zone (no location), re-sampled every 5 minutes, with a 'back to the sun' hold. Four field accents (iris, terracotta, rose, teal) chosen in onboarding."),
    ("Contrast", "Every text/background pair is checked in CI (`scripts/check-contrast.mjs`, plus the Auto palette sampled across a year). AA 4.5:1 for text, 3:1 for UI strokes. Dim by colour, not opacity, wherever words must stay readable."),
]

SPRINGS = [("snappy", "420 / 32", "buttons, chips, toggles, press"), ("smooth", "260 / 30", "cards, panels, Pulse"), ("gentle", "160 / 24", "onboarding flights, hero"),
           ("settle", "340 / 34 / m0.9", "rows and cards landing after a reflow; no bounce"), ("press", "600 / 30", "press / scale feedback"),
           ("panel", "400 / 38", "dialogs, sheets, drawer, rail, search bar; settles in ~240 ms")]
TWEENS = [("micro", "130 ms"), ("ui", "240 ms"), ("screen", "400 ms"), ("hero", "900 ms"), ("ambient", "4 s (landing only)"), ("ink", "700 ms, [0.16, 1, 0.3, 1] (rules, arcs, checks drawing)"),
          ("route", "280 ms out-expo"), ("scan", "150 ms linear, only between real progress reports")]
MOTION_RULES = [
    "Springs for anything the user touches, tweens for anything the system does.",
    "Every surface that appears or leaves animates (routes, dialogs, sheets, popovers, menus, tooltips, panels, list arrivals): finite, ≤ 400 ms, interruptible, transform / opacity / clip-path only. Exits run at 70% of the entrance.",
    "Lists stagger 35–40 ms per item, capped at 8, first arrival only.",
    "Today never loops (an e2e test counts infinite animations on an idle Today and expects 0).",
    "Study Mode gets no ambient motion; entering it is a dim-and-fade, never a slide.",
    "Parallax and scroll-linked motion are allowed on /welcome only.",
    "No layout shift from animation: an animated element occupies exactly its static space (numbers use transform-only digit drums).",
    "Every animation has a reduced-motion path (OS setting or in-app toggle): no travel, no spin, ≤ 120 ms opacity fades, route changes instant.",
    "One animation engine per job: Motion for in-page motion, React `<ViewTransition>` for route and shared-element morphs, the View Transitions API only for the theme reveal. No second library.",
    "Entrance plays once per browser session, never in onboarding's hand-off, never under reduced motion.",
]
SURFACES = [
    ("Route change", "React `<ViewTransition>` per page, direction played on the snapshots with WAAPI: deeper in from 24 px right / out 12 px left, back mirrors it, tabs crossfade with an 8 px rise, Study dims to paper (180 ms) then fades up (220 ms). Header and phone dock stay fixed."),
    ("Shared elements", "Subject card / Today row / page header morph in 400 ms; chip and title fly on their own inside it."),
    ("Dialogs", "scale 0.97 → 1 + opacity on `panel`; scrim fades 200 ms. Below 640 px, form dialogs are bottom sheets."),
    ("Popovers / menus / tooltips", "Grow from the trigger (`--radix-popper-transform-origin`): 160 ms in / 112 ms out; tooltips 120 / 84 ms."),
    ("Drawer / rail / find bar", "Drawer from the right, rail from the left (both `panel`, out at 70%); find bar opens out of its magnifier via clip-path."),
    ("Lists", "Stagger 40 ms, max 8, first arrival only."),
    ("Reduced motion", "Route changes instant; surfaces a 120 ms fade; lists appear; no entrance, no rolling digits, popovers and theme swap instant."),
]

SHORTCUTS = [
    ("⌘K", "Search or jump (subjects, notes, PDF text, actions)"), ("G then T / S / C", "Go to Today / Subjects / Schedule"), ("?", "Shortcuts sheet"),
    ("D / W", "Today timeline: day / week"), ("← →", "Step through exams, or move between classes"), ("Esc", "Close a popover, or fold a subject row"),
    ("⌘\\", "Study: Split / PDF only / Notes only"), ("⌘J", "Study: notes drawer (in split: hop between PDF and notes)"),
    ("⌘F", "Find in the PDF (Enter next, Shift+Enter previous, Esc closes)"), ("⌘G / ⌘⇧G", "Next / previous match"),
    ("⌥⌘T", "Page thumbnails"), ("⌘+ / ⌘−", "Zoom"),
]

STACK = [
    ("Framework", "Next.js 16 (webpack build), React 19.3 with the React Compiler lint", "App Router; view transitions via React `<ViewTransition>`; `AGENTS.md` warns Next 16 differs from older docs"),
    ("Styling", "Tailwind CSS 4 + CSS variables (OKLCH tokens in `app/globals.css`)", "`@theme inline` bridges tokens to utilities; plain CSS for sheen, pdf fade, popovers (`.surface-pop`), view-transition pseudo-elements"),
    ("Animation (free)", "`motion` 14 (`motion/react`)", "springs, `layout` / `layoutId`, `AnimatePresence`, `useInView`, `useAnimate`, `pathLength`, `useTransform(scrollY)`, `frame.render`"),
    ("Animation (paid)", "`motion-plus` 4.3 (Motion+), only through `components/motion/` (ESLint-enforced)", "`AnimateNumber` → `RollingNumber`, `AnimateText` → `RevealText`, `useMagneticPull` → `useMagnetic`, `Typewriter` → `TypeLine`"),
    ("Hand-rolled motion", "`DigitDrum` (transform-only 0–9 columns), Border Beam (retired from Today), Hold-to-confirm, Segmented toggle, command-palette choreography", "Ported from Motion UI source onto Cadence tokens; `@motion/ui-theme` deliberately not installed"),
    ("Browser APIs", "View Transitions API, WAAPI, `clip-path`, `IntersectionObserver`, canvas, `matrix3d`", "route moves, theme reveal circle, dot field, photo perspective, scan line"),
    ("UI primitives", "Radix: Dialog, Dropdown Menu, Popover, Switch, Tooltip, Slot; `cmdk` for the palette", "all restyled; focus return handled by `use-focus-return`"),
    ("Drag and drop", "`@dnd-kit` core / sortable / utilities", "PDFs, units, subject cards"),
    ("Rich text", "Tiptap 3 (starter-kit, list, mathematics, suggestion) + KaTeX", "notes, `/` and `@` menus, page anchors"),
    ("PDF", "`pdfjs-dist` 6", "canvas pages, text layer, search, thumbnails; text extracted for ⌘K"),
    ("OCR", "`tesseract.js` 6, lazy-loaded; self-hosted worker, core and English fast model", "timetable photo → words per cell → suggestions; never loaded up front (checked in CI)"),
    ("Data", "Dexie 4 (IndexedDB), repositories in `lib/repositories`; Zustand for UI state", "local-first; backup/restore as a zip (`fflate`)"),
    ("Panels", "`react-resizable-panels`", "Study split divider"),
    ("Time / dates", "`date-fns` 4, own solar maths (`lib/sun/solar.ts`)", "Auto theme follows the sun without location"),
    ("Fonts", "Geist Sans & Mono (`geist`), Newsreader variable", "self-hosted, offline"),
    ("Quality gates", "Vitest (369 unit tests), Playwright (20 e2e specs, prod build), axe-core, `check-contrast.mjs`, `check-ocr-bundle.mjs`, MotionScore", "Today S, Subjects S, Study S, Schedule S, /welcome A (desktop S)"),
]

FILEMAP = [
    ("app/(app)/today, subjects, schedule, onboarding", "routes; `app/welcome` is the landing; `app/dev/*` are tools (tokens page, seeds)"),
    ("components/today", "instrument, timeline-strip (Ribbon), subject-deck (Register), ledger, exam-hero, entrance"),
    ("components/study", "study-screen, pdf-viewer, notes-drawer, thumb-rail, pdf-find-bar"),
    ("components/schedule", "week-editor, ics-import, trace-layer, photo-reader, review-table"),
    ("components/shell", "app-shell, command-palette, route-view, theme-toggle, shortcuts"),
    ("components/motion", "RollingNumber/DigitDrum, RevealText, TypeLine, useMagnetic, StaggerList"),
    ("lib/motion.ts, lib/surfaces.ts, lib/route-motion.ts", "the motion language: springs, tweens, surface presets, route moves"),
    ("app/globals.css", "tokens, themes, view-transition CSS, popover animation, skeleton"),
    ("docs/MOTION-INVENTORY.md", "every animation, where it lives, how it's built (the long version of this pack)"),
    ("docs/redesign/*, docs/DECISIONS.md", "design direction, plans, and the reasons behind choices"),
]

WEAK = [
    "Subject space: the board is functional but static (drop targets could glow, units could expand with a height spring).",
    "Schedule: plain by design (direct manipulation); a 'now' line and settle animation on the week grid are candidates.",
    "Empty states are calm but quiet: one gentle illustration or ghost interaction per screen.",
    "Phone Today drops the dial (its info is in the Ribbon); a phone-native hero could be explored.",
    "Motion+ pieces not used yet: swipe actions (deadline → done), sparkline (weekly study time), toast stack with Undo, drag-to-dismiss sheet.",
    "Rejected on purpose: confetti, custom cursor, tilt cards, page curtains, ticker, carousel, scramble text.",
    "Untested: the calendar-file import on iOS Safari, and a real phone photo for photo reading (only the generated sample timetable has been read).",
    "Known flake: a rare title-flight race from ⌘K to Study (did not reproduce in 16 runs). Drawer cursor race in Study (the test waits for focus).",
]
KEEP = [
    "Paper-and-ink Almanac identity: rules not boxes, one engraved vignette that carries data per screen, no glass, no gradients on surfaces, no emoji, no card inside a card.",
    "Quiet motion rules above; Today has no loops; Study Mode is still.",
    "WCAG AA everywhere, both themes and every Auto palette; reduced-motion path for every animation.",
    "Local-first: nothing uploaded; offline-capable (self-hosted fonts and OCR).",
    "Motion+ only via `components/motion/`; one engine per job.",
    "Tone: warm, a little dry; urgency is temperature, not alarm; copy like 'Great job!' is banned.",
]

# ───────────────────────── helpers ─────────────────────────
def e(s):
    return html.escape(s)

def md_inline(s):
    # tiny markdown → html: **bold** and `code`
    out, i = "", 0
    while i < len(s):
        if s.startswith("**", i):
            j = s.find("**", i + 2)
            out += "<strong>" + e(s[i + 2:j]) + "</strong>"; i = j + 2
        elif s[i] == "`":
            j = s.find("`", i + 1)
            out += "<code>" + e(s[i + 1:j]) + "</code>"; i = j + 1
        else:
            out += e(s[i]); i += 1
    return out

def img(src, cap="", cls=""):
    return f'<figure class="{cls}"><a href="{src}" target="_blank"><img loading="lazy" src="{src}" alt="{e(cap or src)}"></a><figcaption>{md_inline(cap)}</figcaption></figure>'

def video(name, title, bullets):
    lis = "".join(f"<li>{md_inline(b)}</li>" for b in bullets)
    return f'<article class="vid"><video controls loop muted playsinline preload="metadata" poster="{V}{name}.jpg" src="{V}{name}.mp4"></video><div><h4>{e(title)}</h4><p class="file">{name}.mp4</p><ul>{lis}</ul></div></article>'

def swatch(name, val, note=""):
    return f'<div class="sw"><span style="background:{val}"></span><b>{e(name)}</b><i>{e(val)}</i><em>{e(note)}</em></div>'

def table(head, rows):
    h = "".join(f"<th>{e(x)}</th>" for x in head)
    r = "".join("<tr>" + "".join(f"<td>{md_inline(c)}</td>" for c in row) + "</tr>" for row in rows)
    return f"<table><thead><tr>{h}</tr></thead><tbody>{r}</tbody></table>"

# ───────────────────────── HTML ─────────────────────────
sections = []
toc = []
def sec(id_, title, body):
    toc.append((id_, title))
    sections.append(f'<section id="{id_}"><h2>{e(title)}</h2>{body}</section>')

sec("intro", "What this is", "".join(f"<p>{md_inline(p)}</p>" for p in INTRO) + "<h3>How to use this pack</h3><ul>" + "".join(f"<li>{md_inline(p)}</li>" for p in HOW) + "</ul>")

atlas = ""
for id_, title, blurb, stem in SCREENS:
    figs = "".join(img(f"{S}{stem}-{t}-{d}.png", f"{stem}-{t}-{d}", f"shot {d}") for t, d in THEMES)
    atlas += f'<div class="screen" id="{id_}"><h3>{e(title)}</h3><p>{md_inline(blurb)}</p><div class="quad">{figs}</div></div>'
sec("atlas", "Screen atlas (light and dark, desktop and phone)", "<p class='note'>Order in each row: light desktop, dark desktop, light phone, dark phone. Full-page captures: on phones the floating dock appears mid-page, which is a capture artifact. Click any image for full size.</p>" + atlas)

land = "".join(f"<h3>{e(c)}</h3><div class='strip'>" + "".join(img(f"{S}{st}-{i:02d}.png", f"{st}-{i:02d}", "shot") for i in range(1, n + 1)) + "</div>" for st, c, n in LANDING)
sec("landing", "Landing page /welcome", land)
sec("onboarding", "Onboarding", "<div class='strip'>" + "".join(img(f"{G}{n}.png", f"{n}: {c}", "shot") for n, c in ONBOARDING) + "</div>")
sec("palettes", "The Auto palette through the day", "<p>Today at seven times. The page's palette follows the real clock and sun; the demo data pins Today's own clock to 12:00, so the dial reads noon in every frame. Look at the colour, not the time.</p><div class='strip'>" + "".join(img(f"{S}palette-today-{h}.png", f"{cap}", "shot") for h, cap in PALETTES) + "</div>")
sec("closeups", "Close-ups of the parts that move", "<div class='strip'>" + "".join(img(f"{S}{n}.png", c, "shot") for n, c in CLOSEUPS) + "</div>")
sec("gallery", "More states and screens (dark, from the main gallery)", "<div class='strip'>" + "".join(img(f"{G}{n}.png", f"{n}: {c}", "shot") for n, c in GALLERY_MORE) + "</div>")
sec("videos", "Recordings: every interaction", "<p class='note'>Each is 12–30 s, silent, looping. Bullets say what to watch for.</p>" + "".join(video(*v) for v in VIDEOS))

sw = "<h3>Colour (OKLCH)</h3><div class='cols'><div><h4>Parchment (light)</h4>" + "".join(swatch(*t) for t in TOKENS_LIGHT) + "</div><div class='dk'><h4>Lamplight (dark)</h4>" + "".join(swatch(*t) for t in TOKENS_DARK) + "</div></div>"
sw += "<h3>Subject pigments</h3><div class='pig'>" + "".join(f"<div><span style='background:{a}'></span><span style='background:{b}'></span><b>{i+1} {n}</b></div>" for i, (a, b, n) in enumerate(zip(SUBJECT_LIGHT, SUBJECT_DARK, SUBJECT_NAMES))) + "</div>"
sw += "<h3>Typography</h3>" + table(["Role", "Face", "Size / settings"], TYPE_TABLE)
sw += "<h3>System</h3>" + table(["Aspect", "Decision"], SYSTEM_ROWS)
sw += "<h3>Live token pages</h3>" + "<div class='strip'>" + img(S + "tokens-light.png", "tokens-light (/dev/tokens)", "shot") + img(S + "tokens-dark.png", "tokens-dark (/dev/tokens)", "shot") + "</div>"
sec("design", "Design system", sw)

mo = "<h3>Springs (lib/motion.ts)</h3>" + table(["Name", "stiffness / damping", "Used for"], SPRINGS)
mo += "<h3>Tweens</h3>" + table(["Name", "Value"], TWEENS)
mo += "<h3>Rules</h3><ul>" + "".join(f"<li>{md_inline(r)}</li>" for r in MOTION_RULES) + "</ul>"
mo += "<h3>How surfaces move</h3>" + table(["Surface", "Motion"], SURFACES)
mo += "<p>The exhaustive per-screen list (every animation, how it's built, which file) is <code>docs/MOTION-INVENTORY.md</code>.</p>"
sec("motion", "Motion language", mo)

sec("keys", "Keyboard", table(["Keys", "Does"], SHORTCUTS))
sec("stack", "Technology and libraries", table(["Layer", "What", "Notes"], STACK) + "<h3>Where things live</h3>" + table(["Path", "What"], FILEMAP))
sec("next", "For the next version", "<h3>Keep (constraints)</h3><ul>" + "".join(f"<li>{md_inline(x)}</li>" for x in KEEP) + "</ul><h3>Weak spots and open ideas</h3><ul>" + "".join(f"<li>{md_inline(x)}</li>" for x in WEAK) + "</ul><h3>Regenerate this pack</h3><pre>npm run build &amp;&amp; npm run start -- -p 3101\nnpx playwright test -c playwright.shots.config.ts e2e-shots/reference.spec.ts\npython3 docs/reference/build_reference.py</pre><p>The videos are recorded as .webm into <code>a scratch folder</code> then converted to mp4 with ffmpeg.</p>")

CSS = """
:root{--bg:#faf5ec;--s1:#fffdf7;--s2:#f3ecdf;--tx:#2a2420;--mu:#6b5f55;--bd:#2a242022;--ac:#b8502a}
@media (prefers-color-scheme:dark){:root{--bg:#171410;--s1:#1f1b16;--s2:#27221c;--tx:#f0e9de;--mu:#b5a999;--bd:#f0e9de22;--ac:#e8855a}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--tx);font:16px/1.55 ui-sans-serif,system-ui,-apple-system,sans-serif}
header.top{padding:56px 24px 24px;max-width:1280px;margin:auto}header.top h1{font:400 56px/1 Georgia,serif;margin:0 0 8px;letter-spacing:-.02em}header.top p{color:var(--mu);max-width:60ch;margin:0}
.layout{display:grid;grid-template-columns:200px 1fr;gap:32px;max-width:1280px;margin:auto;padding:0 24px 80px}
nav.toc{position:sticky;top:16px;align-self:start;font-size:14px}nav.toc a{display:block;padding:5px 0;color:var(--mu);text-decoration:none}nav.toc a:hover{color:var(--ac)}
section{margin:0 0 56px}h2{font:400 32px Georgia,serif;border-top:1px solid var(--bd);padding-top:20px;margin:0 0 16px}h3{font:600 13px ui-monospace,monospace;text-transform:uppercase;letter-spacing:.12em;color:var(--mu);margin:28px 0 10px}h4{margin:0 0 4px;font-size:16px}
p,li{max-width:80ch}code{font:13px ui-monospace,monospace;background:var(--s2);padding:1px 5px;border-radius:5px}pre{background:var(--s2);padding:14px;border-radius:10px;overflow:auto}
.note{color:var(--mu);font-size:14px}.quad{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;align-items:start}.strip{display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:12px}
figure{margin:0;background:var(--s1);border:1px solid var(--bd);border-radius:10px;overflow:hidden}figure img{display:block;width:100%;height:auto}figcaption{font-size:12px;color:var(--mu);padding:6px 8px}
.quad figure:nth-child(-n+2){grid-column:span 2}.screen{margin-bottom:36px}
.vid{display:grid;grid-template-columns:minmax(0,1.5fr) minmax(0,1fr);gap:20px;margin:0 0 28px;background:var(--s1);border:1px solid var(--bd);border-radius:12px;padding:14px}.vid video{width:100%;border-radius:8px;background:#000}.vid .file{font:12px ui-monospace,monospace;color:var(--mu);margin:0 0 8px}.vid ul{margin:0;padding-left:18px;font-size:14px}
table{border-collapse:collapse;width:100%;font-size:14px}th,td{text-align:left;vertical-align:top;border-bottom:1px solid var(--bd);padding:8px 10px}th{font:600 12px ui-monospace,monospace;text-transform:uppercase;letter-spacing:.1em;color:var(--mu)}
.cols{display:grid;grid-template-columns:1fr 1fr;gap:20px}.sw{display:grid;grid-template-columns:34px 1fr;gap:0 10px;align-items:center;margin:0 0 8px;font-size:13px}.sw span{grid-row:span 3;width:34px;height:34px;border-radius:8px;border:1px solid var(--bd)}.sw i{font:12px ui-monospace,monospace;color:var(--mu)}.sw em{color:var(--mu);font-size:12px}.sw b{font-weight:600}
.pig{display:grid;grid-template-columns:repeat(5,1fr);gap:10px}.pig div{display:flex;flex-wrap:wrap;gap:4px;align-items:center;font-size:12px}.pig span{width:40px;height:28px;border-radius:6px}.pig b{width:100%;font-weight:500}
@media(max-width:900px){.layout{grid-template-columns:1fr}nav.toc{display:none}.quad{grid-template-columns:repeat(2,1fr)}.quad figure:nth-child(-n+2){grid-column:span 2}.vid,.cols{grid-template-columns:1fr}.pig{grid-template-columns:repeat(2,1fr)}header.top h1{font-size:40px}}
"""
nav = "".join(f'<a href="#{i}">{e(t)}</a>' for i, t in toc)
page = f'<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Cadence reference</title><style>{CSS}</style></head><body><header class="top"><h1>Cadence, as built</h1><p>A visual reference of every screen, token, motion and interaction in Cadence V2, for planning the next UI/UX version.</p></header><div class="layout"><nav class="toc">{nav}</nav><main>{"".join(sections)}</main></div></body></html>'
open(os.path.join(HERE, "index.html"), "w").write(page)

# ───────────────────────── Markdown ─────────────────────────
m = ["# Cadence, as built: UI/UX reference", "", "*Visual version: open `index.html` next to this file. All media is under `media/`.*", ""]
m += ["## What this is", ""] + INTRO + ["", "### How to use this pack", ""] + [f"- {x}" for x in HOW] + [""]
m += ["## Screen atlas", "", "Per screen: light desktop, dark desktop, light phone, dark phone.", ""]
for id_, title, blurb, stem in SCREENS:
    m += [f"### {title}", "", blurb, ""] + [f"![{stem}-{t}-{d}]({S}{stem}-{t}-{d}.png)" for t, d in THEMES] + [""]
m += ["## Landing page /welcome", ""]
for st, c, n in LANDING:
    m += [f"**{c}**", ""] + [f"![{st}-{i:02d}]({S}{st}-{i:02d}.png)" for i in range(1, n + 1)] + [""]
m += ["## Onboarding", ""] + [f"![{c}]({G}{n}.png)" for n, c in ONBOARDING] + [""]
m += ["## Auto palette through the day", "", "Palette follows the real clock and sun; the demo pins Today's own clock to 12:00 (dial reads noon in every frame).", ""] + [f"![{c}]({S}palette-today-{h}.png)" for h, c in PALETTES] + [""]
m += ["## Close-ups", ""] + [f"![{n}]({S}{n}.png)  \n{c}\n" for n, c in CLOSEUPS]
m += ["## More states (dark gallery)", ""] + [f"![{n}]({G}{n}.png)  \n{c}\n" for n, c in GALLERY_MORE]
m += ["## Recordings", ""]
for name, title, bullets in VIDEOS:
    m += [f"### [▶ {title}]({V}{name}.mp4)", ""] + [f"- {b}" for b in bullets] + [""]
m += ["## Design system", "", "### Colour: Parchment (light)", ""] + [f"- `{a}` `{b}` {c}" for a, b, c in TOKENS_LIGHT]
m += ["", "### Colour: Lamplight (dark)", ""] + [f"- `{a}` `{b}` {c}" for a, b, c in TOKENS_DARK]
m += ["", "### Subject pigments (light / dark)", ""] + [f"- {i+1} {n}: `{a}` / `{b}`" for i, (a, b, n) in enumerate(zip(SUBJECT_LIGHT, SUBJECT_DARK, SUBJECT_NAMES))]
m += ["", "### Typography", ""] + [f"- **{a}**: {b}. {c}" for a, b, c in TYPE_TABLE]
m += ["", "### System", ""] + [f"- **{a}**: {b}" for a, b in SYSTEM_ROWS]
m += ["", "![tokens-light](media/shots/tokens-light.png)", "![tokens-dark](media/shots/tokens-dark.png)", ""]
m += ["## Motion language", "", "### Springs (stiffness / damping)", ""] + [f"- `{a}` {b}: {c}" for a, b, c in SPRINGS]
m += ["", "### Tweens", ""] + [f"- `{a}` {b}" for a, b in TWEENS]
m += ["", "### Rules", ""] + [f"- {r}" for r in MOTION_RULES]
m += ["", "### How surfaces move", ""] + [f"- **{a}**: {b}" for a, b in SURFACES]
m += ["", "Per-screen detail of every animation: `docs/MOTION-INVENTORY.md`.", "", "## Keyboard", ""] + [f"- `{a}`: {b}" for a, b in SHORTCUTS]
m += ["", "## Technology and libraries", ""] + [f"- **{a}**: {b}. {c}" for a, b, c in STACK]
m += ["", "### Where things live", ""] + [f"- `{a}`: {b}" for a, b in FILEMAP]
m += ["", "## For the next version", "", "### Keep (constraints)", ""] + [f"- {x}" for x in KEEP]
m += ["", "### Weak spots and open ideas", ""] + [f"- {x}" for x in WEAK]
m += ["", "### Regenerate", "", "```", "npm run build && npm run start -- -p 3101", "npx playwright test -c playwright.shots.config.ts e2e-shots/reference.spec.ts", "python3 docs/reference/build_reference.py", "```", ""]
open(os.path.join(HERE, "REFERENCE.md"), "w").write("\n".join(m))
print("ok", len(page) // 1024, "KB html,", len("\n".join(m)) // 1024, "KB md")
