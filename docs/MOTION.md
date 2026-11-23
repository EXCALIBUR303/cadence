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
7. **At most one attention effect per screen.** Attention is a budget. *Since the Almanac redesign (2026-11-21) Today spends none:* no looping animation of any kind (an end-to-end test counts infinite animations on an idle Today and expects 0). Emphasis comes from linked highlighting and the entrance, both of which end.
8. **Dim by colour, not by opacity, wherever the words must stay readable** (classes that are over or skipped). The one deliberate exception is linked highlighting (see `docs/DECISIONS.md`).
9. **Every surface that appears or leaves animates** (route changes, dialogs, sheets, popovers, menus, tooltips, panels, list arrivals). Finite, at most 400 ms (`SURFACE_MAX_MS`), interruptible, transform / opacity / clip-path only. Exits run at 70% of the entrance (`exitAfter()`). *Added in V2 stage 3M (PLAN_V2_MOTION §3).*
10. **Parallax and scroll-linked motion are allowed on `/welcome` only.** That lifts the "revisit for a public landing page" note under Rejected; inside the app they stay out.
11. **Rules 4 (Study Mode stays still) and 7 (Today has no loops) are unchanged.** Entering Study is a dim-and-fade, never a slide; the dots and rings of the background layer are static.

### How surfaces move (V2 stage 3M)

| Surface | Motion | Where |
|---|---|---|
| Route change | React `<ViewTransition>` in each page (`RouteView`); the move (deeper / back / side / study-in / study-out / none) is worked out by the shell and played on the snapshots with WAAPI. Deeper: in from 24 px right, out 12 px left; back mirrors it; tabs: a crossfade with an 8 px rise; Study: the page dims to paper (180 ms), then Study fades up (220 ms). The arriving page waits 70 ms so the two never double-expose. Header and phone dock stay fixed (named `shell-header` / `shell-dock`). | `components/shell/route-view.tsx`, `lib/route-motion.ts`, `globals.css` |
| Shared elements | A subject's card / Today row / page header morph (400 ms); inside it the chip and the title fly on their own. The old picture hands over in 160 ms so the card's text never balloons. | `subjects-screen.tsx`, `subject-deck.tsx`, `subject-screen.tsx` |
| Dialogs | scale 0.97 → 1 with opacity, `springs.panel` {400, 38}; scrim fades 200 ms | `lib/surfaces.ts` (`useSurface`) |
| Sheets | slide up from the bottom edge on `panel` (form and backup dialogs below 640 px) | `useSurface("adaptive")` |
| Popovers, menus, tooltips | grow from the trigger (`--radix-popper-transform-origin`), 160 ms in / 112 ms out; tooltips 120 / 84 | `.surface-pop`, `.surface-tip` in `globals.css` |
| Pulse panel | a popover: scale 0.96 → 1 from the capsule | `components/pulse/pulse.tsx` |
| Lists | 40 ms stagger, capped at 8, first arrival only (items added later come in at once) | `components/motion/stagger.tsx` (Subjects grid, Schedule exams and deadlines, Pulse glance) |
| Reduced motion | route changes instant; surfaces a 120 ms fade, nothing scales or travels; lists appear | all of the above |

## Keep

| Piece | Source | Where in Cadence | Contexts | Status / step |
|---|---|---|---|---|
| **AnimateNumber** → `RollingNumber` | Motion+ `motion-plus/react` | Exam countdowns, coverage %, study-time totals, deadline "in Xh". Numbers whose width never changes (`fixedWidth`: the centre clock, the Pulse's minutes) are Cadence's own transform-only digit drums since V2 stage 12, because AnimateNumber animates digit widths even when they can't change | Everywhere (it's direct feedback, not ambient) | ✅ built (`components/motion/rolling-number.tsx`) |
| ~~**Border Beam** → `BorderBeam`~~ | Motion UI `border-beam` (ported) | **Retired from Today (redesign stage 4):** an orbiting beam is a looping animation. The file stays for `/dev/today-preview` only | n/a | ⛔ retired |
| **Typewriter** → `TypeLine` | Motion+ `motion-plus/react` | One line under the landing headline, typed once; the cursor blinks twice and goes (the default blinks forever, a loop); its space is reserved so nothing shifts (`components/motion/type-line.tsx`) | `/welcome` only | ✅ V2 stage 3L |
| **AnimateText** → `RevealText` | Motion+ `motion-plus/react` | The Today greeting reveals word by word, once per browser session (`components/motion/reveal-text.tsx`; plain text under reduced motion or when it shouldn't play) | Orient only | ✅ redesign stage 1 |
| **MagneticPull** → `useMagnetic` | Motion+ `useMagneticPull` | The single terracotta "Revise next" button, clamped to 6 px; off for touch and reduced motion (`components/motion/use-magnetic.ts`). The Motion+ `Cursor` is *not* used | Orient only | ✅ redesign stage 4 |
| **Command palette** choreography | Motion UI `command-palette` (ported onto `cmdk` + Radix Dialog, not Base UI) | ⌘K | Everywhere | Step 3 |
| **Notifications stack** (grouped → expanded) | Motion UI `list-notifications-stack` (reference) | Pulse "glance" list and the "2 updates while you focused" bundle | Everywhere | Step 3 |
| **Toast stack** | Motion UI `toast-stack` (ported) | Action feedback with Undo only ("Deadline marked done · Undo", "3 PDFs added"). **Never reminders** — those belong to the Pulse | Orient only, bottom-centre | Step 3 / 6 |
| **Skeleton → content morph** | Motion UI `skeleton` (ported) | Material grid, PDF thumbnails, first Today load | Everywhere | Step 5 / 6 |
| **Segmented toggle / smooth tabs** | Motion UI `segmented-toggle`, `smooth-tabs` | Day/Week timeline toggle; Study Mode layout switch (Split / PDF / Notes) | Everywhere (direct manipulation) | Step 5 / 7 |
| **Hold to confirm** | Motion UI `hold-to-confirm` (ported, colours → `--danger`) | Destructive cascades only: delete subject, delete semester | Orient only | Step 6 |
| **Sheet** (drag to dismiss) | Motion UI `sheet` | Notes slide-over in "PDF only" layout; later the mobile glance view | Study + mobile | Step 7 |
| **Progress bar with ticks** | Motion UI `progress-bar` (reference) | Exam coverage bar with one tick per unit | Orient only | Step 5 |
| **Route transitions + shared elements** | React's own `<ViewTransition>` (Next 16), not Motion's `AnimateView`: it already pairs names across routes and works with Next's kept-alive pages | Every route change; subject card / row → header with its chip and title | Everywhere (instant under reduced motion) | ✅ V2 stage 3M |

## Candidates — decide in the step that needs them

| Piece | Why it might fit | Decide in |
|---|---|---|
| ~~Split / stagger reveal~~ | Used on Today's greeting (`RevealText`); onboarding headlines still candidates | redesign stage 1 |
| ~~Magnetic pull~~ | Used on Today's Revise button (`useMagnetic`) | redesign stage 4 |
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
| **Parallax / scroll-reveal sections** | Marketing-site patterns; Cadence is an app with short pages. **Lifted for `/welcome` only (rule 10, V2 stage 3L).** |

## Addendum — Today after the Almanac redesign (2026-11-21)

Tokens are in `lib/motion.ts`: springs `settle` {340, 34, 0.9} and `press`, tweens `ink` (0.7 s, `[0.16, 1, 0.3, 1]`) and `fade`, `ENTRANCE_STAGGER_MS` 40 (max 8 items). Everything animates opacity, transform or `pathLength` only. The full list of what moves, and where, is in `docs/MOTION-INVENTORY.md` ("Today — The Almanac"). Rules that came out of the redesign:

- **One animation engine per job.** Motion (`motion/react`) for in-page motion, React `<ViewTransition>` for the row → page morph, the View Transitions API only for the theme reveal. No second library.
- **Linked highlighting is DOM-only** (one store, one write; `data-subject` / `data-linked`). Never put `data-subject` on an element whose opacity Motion also animates.
- **Entrance plays once per browser session**, never in onboarding's hand-off, never under reduced motion, and finishes in about a second.
- **Reduced motion** (OS or in-app toggle): no entrance, no travel, no rolling digits, popovers and the theme swap are instant. An end-to-end walkthrough checks it.

## Audit results (V2 stage 12, 2026-11-23)

Runtime MotionScore, local, production build: **Today S** (desktop S, mobile S; it was A), Subjects S, Study S, Schedule S, `/welcome` A (desktop S, mobile A). Every target in PLAN_V2 §4.12 and PLAN_V2_MOTION §7 is met. What changed and what was left on purpose is in `docs/DECISIONS.md` ("V2 — Audit and polish").

