# Cadence × Motion+ — what we use, where, and what we don't

Decided 2026-11-16 in the polish pass before Step 3. This extends BLUEPRINT §C (animation principles) and §G4 (motion language). If a later step wants something not on the **Keep** list, add it here first with the reason.

Live reference: `/dev/today-preview/before` vs `/after` (screenshots in `docs/screenshots/`).

## House rules

1. **Motion+ only through `components/motion/`.** App code imports `RollingNumber`, `BorderBeam`, etc., never `motion-plus` directly (ESLint enforces it). One place to restyle, gate on reduced motion, or swap out.
2. **Port Motion UI items by hand; don't install `@motion/ui-theme`.** Motion UI ships its own token system (`--primary`, …) that would fight ours. Read the source in `~/Claude/motion-docs/motion-ui/src/`, then rebuild it in `components/motion/` on Cadence tokens (`var(--accent)`, `--surface-*`, `--radius-*`) and our springs (`lib/motion.ts`).
3. **Every animated component has a reduced-motion path** — `useMotionAllowed()` for loops, `useTransition()` / the component's own fallback for transitions. Reduced = no travel, no spin, ≤120ms opacity fades, no ambient loops.
4. **Study Mode gets no ambient motion.** Nothing from the "Orient only" column below may render inside Study Mode.
5. **No layout shift from animation.** A component that animates must occupy exactly the space of its static equivalent (see `RollingNumber`, verified pixel-identical before/after and mid-roll).
6. **Performance target: A or better** on the MotionScore audit (`/motion` → Performance Doctor) for every surface we ship; run it after Steps 5 and 7.
7. **At most one attention effect per screen** (one Border Beam, one breathing element). Attention is a budget.

## Keep

| Piece | Source | Where in Cadence | Contexts | Status / step |
|---|---|---|---|---|
| **AnimateNumber** → `RollingNumber` | Motion+ `motion-plus/react` | Exam countdowns, Pulse minutes, coverage %, study-time totals, deadline "in Xh" | Everywhere (it's direct feedback, not ambient) | ✅ built (`components/motion/rolling-number.tsx`) |
| **Border Beam** → `BorderBeam` | Motion UI `border-beam` (ported) | Only the single nearest exam card, only when ≤7 days away | Orient only | ✅ built (`components/motion/border-beam.tsx`) |
| **Command palette** choreography | Motion UI `command-palette` (ported onto `cmdk` + Radix Dialog, not Base UI) | ⌘K | Everywhere | Step 3 |
| **Notifications stack** (grouped → expanded) | Motion UI `list-notifications-stack` (reference) | Pulse "glance" list and the "2 updates while you focused" bundle | Everywhere | Step 3 |
| **Toast stack** | Motion UI `toast-stack` (ported) | Action feedback with Undo only ("Deadline marked done · Undo", "3 PDFs added"). **Never reminders** — those belong to the Pulse | Orient only, bottom-centre | Step 3 / 6 |
| **Skeleton → content morph** | Motion UI `skeleton` (ported) | Material grid, PDF thumbnails, first Today load | Everywhere | Step 5 / 6 |
| **Segmented toggle / smooth tabs** | Motion UI `segmented-toggle`, `smooth-tabs` | Day/Week timeline toggle; Study Mode layout switch (Split / PDF / Notes) | Everywhere (direct manipulation) | Step 5 / 7 |
| **Hold to confirm** | Motion UI `hold-to-confirm` (ported, colours → `--danger`) | Destructive cascades only: delete subject, delete semester | Orient only | Step 6 |
| **Sheet** (drag to dismiss) | Motion UI `sheet` | Notes slide-over in "PDF only" layout; later the mobile glance view | Study + mobile | Step 7 |
| **Progress bar with ticks** | Motion UI `progress-bar` (reference) | Exam coverage bar with one tick per unit | Orient only | Step 5 |
| **AnimateView** (shared element across views) | **Free** `motion/react-animate-view` (moved out of Motion+; needs React 19.3 ✓) | Subject card → Subject space → Study Mode chain | Everywhere | Step 6 — first verify Next 16 App Router + React `ViewTransition` behaviour |

## Candidates — decide in the step that needs them

| Piece | Why it might fit | Decide in |
|---|---|---|
| **Typewriter** | Onboarding arrival line "Let's set up your semester." | Step 4 |
| **Split / stagger reveal** | Onboarding headlines | Step 4 (prefer our own stagger helper first) |
| **Magnetic pull** | The single onboarding "Begin" button | Step 4 (only if it doesn't fight keyboard focus) |
| **Swipe actions** | Swipe a deadline to done | Phase 2 mobile |
| **Sparkline** | Weekly study time | Phase 2 weekly review |

## Rejected (and why)

| Piece | Reason |
|---|---|
| **Confetti** | Blueprint tone: "warm, a little dry … no 🎉 Great job!!!". Completion gets a quiet glint, not a party. |
| **Cursor** (custom cursor) | Productivity tool + text selection in PDFs/notes; hurts precision and accessibility. |
| **Tilt card** | §C rule 5: no scale/tilt on large text cards (blurs text). |
| **Page curtains / mask wipe** | §C rule 1: motion explains space. Destinations switch with shared elements, not theatrical wipes. |
| **Ticker / logo ticker** | No marquee content in this product. |
| **Carousel / Gallery / Coverflow** | Subjects are a grid you scan, not a reel you browse. |
| **ScrambleText** | Reads as "hacker" gimmick; conflicts with calm-focus tone. |
| **Parallax / scroll-reveal sections** | Marketing-site patterns; Cadence is an app with short pages. Revisit only for a public landing page. |
