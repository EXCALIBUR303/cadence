# Cadence — Concept V2 brief (for Opus planning)

> **Status: complete (2026-11-23).** Every stage of `PLAN_V2.md` and `PLAN_V2_MOTION.md` (0–12, with 3M, 3L and 7b) is built and committed, and nothing was cut: the Auto sun theme, the hero instrument, the landing page, and the whole backlog (class moves, subject notes, the notes drawer, ⌘F and ⌘K over PDF text, the thumbnail rail, four-corner alignment, calendar import and reading a timetable photo). Stage 12's audit: MotionScore Today **S** (desktop and mobile), Subjects, Study and Schedule S, `/welcome` A; axe clean in both families and in the dawn, golden, dusk and before-dawn palettes; an iOS Simulator pass. Details in `docs/DECISIONS.md`, pictures in `docs/gallery/` (40–52).

Written 2026-11-21 after the Almanac redesign shipped. Goal from Sid: the app should not feel like a simple dashboard; it should open like a showpiece site (anime.js, Porsche, Lusion), and its light/dark should follow the real sun.

## What the reference sites do (looked at on 2026-11-21)
- **anime.js:** the first screen is a living instrument: concentric rings, a staggered bar field and a drawn path moving together, with the headline laid over it. Precision, not decoration; every element is driven by the same timeline.
- **Porsche:** one full-bleed cinematic image, one short sentence, almost no chrome, a single scroll cue. Restraint is the luxury.
- **Lusion:** the loader is part of the show (a rolling counter), 3D/WebGL everywhere.

## Concept: "The Sky Clock"
1. **Sun-driven theme.** Three modes: Light, Dark, **Auto (sun)**. Auto computes sunrise and sunset locally (NOAA formula, no dependency, no network) from latitude/longitude and the clock. Location is optional: ask once with `navigator.geolocation`, store only ~1° rounded coordinates in local prefs, never send them anywhere; without permission fall back to 06:30 to 18:30 from the device's time zone. The switch plays the existing circular theme reveal. Better than a binary swap: a continuous palette across the day (dawn blush, noon ivory, golden hour, dusk, Lamplight night) by interpolating token values per minute.
2. **Instrument hero (anime.js).** The Day Dial grows into the first screen's centrepiece: a large ring with the day's classes as arcs, the exam countdown as an inner ring, the sun marker on the real sun position, tick marks that stagger in once per session and then sit still.
3. **Cinematic restraint (Porsche).** First viewport: greeting, one sentence, the instrument, a scroll cue. Ribbon, Register and Ledger arrive as the page scrolls, not all at once.
4. **Theatre for the entrance (Lusion).** A short rolling-number moment (the clock or the exam countdown resolving) instead of a spinner, once per session.

Options to choose between: **A Quiet Sky** (auto theme + continuous palette only), **B Instrument** (A + hero dial), **C Observatory** (B + full-bleed sky scene on Today). Recommendation: B.

## Rules this concept bends (needs Sid's yes)
The Almanac anti-patterns said: no gradients on surfaces, no looping animation on the dashboard, no heavy WebGL. Keep them: the sky is flat colour steps interpolated over minutes (not a loop), the dial is SVG, and anything that moves ends. Option C would need a gradient wash behind the hero: a deliberate exception.

## Measured state to build on
- MotionScore runtime audit of seeded Today: **A, 86/100** (desktop S, mobile B). 89% S-tier. C-tier: SVG stroke-dasharray on dial arcs (no compositor path), Pulse capsule layout radius. **D on mobile: frame thrashing** around the Pulse capsule, the storage badge and RollingNumber (mostly library-internal). Report id `dr_219da943cac9` in the Motion+ report card.
- Real WebKit (iOS 27 Simulator, iPhone 18 Pro): Today renders correctly; Register two-tap works; the phone header (wordmark + icons + Pulse pill) takes about 19% of the screen height: a candidate for a one-row header.
- Axe clean in both themes; 206 unit tests; e2e in groups.

## Backlog to fold into the plan
PDF ⌘F search + page-thumbnail rail; PDF-only notes drawer; subject-level notes page; per-date class exceptions beyond Skip (move, extra); photo skew alignment; ICS/vision timetable import; Pulse thrash fix; one-row phone header.

## Tool notes
`/dev/pulse?demo=busy&go=/today` seeds the busy demo and redirects (for auditors with a fresh browser). MotionScore needs `PUPPETEER_EXECUTABLE_PATH` set to the installed Chrome here.

## Decisions (Sid, 2026-11-21)
- Direction **B (Instrument)**: auto sun theme + continuous palette + hero dial. No full-bleed gradient sky (that was option C).
- **All backlog items are in scope**, not deferred: PDF ⌘F search + thumbnail rail, PDF-only notes drawer, subject-level notes page, class moves/extras (per-date exceptions), photo skew alignment, ICS/vision timetable import, Pulse thrash fix, one-row phone header.
- Workflow: **Opus plans** (staged, one commit per stage, each with a definition of done and checks, like `IMPLEMENTATION_PLAN.md`), **Sonnet 5.5 builds** stage by stage with Sid's "continue" between stages.
- Opus deliverable: `docs/redesign/PLAN_V2.md` (ordered stages, dependencies and risks, what to cut if too big, new dependencies justified one by one). Opus does not write app code.
