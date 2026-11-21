# Cadence redesign — Implementation plan (for Sonnet 5.5)

> **Status: all ten stages are built and committed (2026-11-21).** What was decided and measured along the way is in `docs/DECISIONS.md` ("Redesign — The Almanac").

Scope of this round: **the Today dashboard, the header/shell, and the design tokens/fonts that every screen inherits.** Other screens get the new look through tokens only. Read all four sibling documents first; this file is the order of work and the definition of done.

## 0. Hard constraints (breaking any of these is a regression)

1. **One composition.** `TodayView` (`components/today/today-view.tsx`) is rendered both by the live page (`today-screen.tsx`) and by onboarding's assembly (`components/onboarding/onboarding.tsx`, `flight` prop). Keep that: redesign *inside* `TodayView`; keep its props (`name, now, model, flight, onCompleteDeadline, onUndoDeadline`); keep `layoutId={subjectLayoutId(id)}` on each subject item so onboarding chips still fly into the Register. In `flight` mode: no entrance sequence, no view transitions, no popovers.
2. **Data model.** `buildTodayModel` stays pure and tested; extend it, don't fork it. New data arrives through `loadTodayExtras` (cache key `today-extras`, primed by onboarding) and the reminder feed. UI never imports Dexie (lint enforces).
3. **Behaviour preserved:** deadline complete + Undo, Day/Week, exam season rules (≤ 7 days), Revise next → Study Mode, Resume, Pulse, ⌘K + quick add, storage badge, reduced motion (OS + in-app toggle), theme toggle + saved preference, all routes.
4. **Rules from `docs/MOTION.md`:** Motion+ imports only in `components/motion/`; reduced-motion path everywhere; no ambient motion in Study Mode; ≤ 1 attention effect per screen.
5. **Tests stay green:** `npm run typecheck`, `npm run lint`, `npm test`, `npm run build`, `npm run e2e` (run outside the sandbox: it binds a port and launches Chrome), `node scripts/check-contrast.mjs`.
6. **Dexie query cache stays disabled** (`lib/db/schema.ts`).

## 1. Preserve / redesign / create

**Preserve as-is (logic):** `lib/today/model.ts` (extend), `lib/today/extras.ts` (extend), `lib/today/summary.ts`, `today-screen.tsx` (wiring), `components/motion/rolling-number.tsx`, `components/ui/segmented.tsx`, `components/pulse/*` (restyle via tokens only), `components/shell/command-palette.tsx`, `quick-add-host.tsx`, `backup-dialog.tsx`, `storage-badge.tsx` (logic), `GlyphRing` + glyphs.

**Redesign (same file, new markup/style):**
| File | Becomes |
|---|---|
| `components/today/today-view.tsx` | New layout: Masthead → Exam card → Ribbon → Register + Ledger → Footer rail; owns the `data-subject-focus` root and the entrance gate |
| `components/today/exam-hero.tsx` | Exam ledger card with stepper, unit ticks, magnetic CTA (no BorderBeam) |
| `components/today/coverage-bar.tsx` | Unit ticks with per-unit fill + popover |
| `components/today/timeline-strip.tsx` | The Ribbon (`TimelineStrip`) and the restyled `WeekGrid`; blocks become popover triggers; roving focus |
| `components/today/subject-deck.tsx` | The Register (rows, expand, morph link, contour texture) |
| `components/today/exam-rail.tsx` + `deadline-list.tsx` | The Ledger (one panel, two sections, filters) |
| `components/today/continue-strip.tsx` | Left half of the footer rail |
| `components/shell/app-shell.tsx` | Header: wordmark + star, icon nav, "Search or jump ⌘K", theme toggle, Pulse, user; footer rail slot (storage badge moves into Today's rail on `/today`, stays as is elsewhere) |
| `app/globals.css` | New token values (both themes), grain, radii, shadows, `--dur-ink`, focus styles |
| `app/layout.tsx` | Newsreader via `next/font/local`; `--font-display` points to it; first-visit default theme becomes `light` |

**Create:**
| New file | Purpose |
|---|---|
| `components/today/day-dial.tsx` | The live sundial (SVG), arcs as focusable controls |
| `components/today/ribbon-popover.tsx` | Class/deadline popover (Radix Popover) with Open / Skipping today (+Undo) / Edit in Schedule |
| `components/today/ledger-filter.tsx` | All · Overdue · This week segmented with counts |
| `components/today/contour.tsx` | Deterministic subject texture: seeded (FNV hash of subject id) set of 12–24 smooth contour paths, memoised, `currentColor`, aria-hidden |
| `components/today/footer-rail.tsx` | Continue + storage status rail |
| `components/today/entrance.ts` | `useEntrance()` → `{ play: boolean }` (sessionStorage flag, false in flight / reduced motion) |
| `lib/today/focus.ts` | Subject-focus store (Zustand) + `useSubjectFocusProps(subjectId, source)` returning hover/focus handlers |
| `components/motion/reveal-text.tsx` | Wrapper over Motion+ `AnimateText` with reduced-motion fallback (plain text) |
| `components/motion/use-magnetic.ts` | Wrapper over Motion+ `useMagneticPull` (disabled for reduced motion / coarse pointers) |
| `components/shell/theme-toggle.tsx` | Sun/moon button + view-transition reveal |
| `components/shell/shortcuts.tsx` | `G` + `T/S/C`, `D/W`, `?` sheet (Radix Dialog) |
| Glyphs | Add `nav-today`, `nav-subjects`, `nav-schedule`, `sun`, `moon`, `star` to `components/shell/icons.tsx` in the existing stroke style |

## 2. Data additions (all in `lib/today/extras.ts` + `model.ts`, with unit tests)

| Field | Shape | Source |
|---|---|---|
| `extras.subjectUnits` | `Record<subjectId, { groupId, name, revised, total }[]>` in unit order | groups + materials (already loaded there) |
| `extras.examUnits` | `Record<examId, { groupId, name, revised, total, next?: NextMaterial }[]>` (whole subject → all its units) | same + exam `syllabusGroupIds` |
| `extras.lastStudied` | `Record<subjectId, epochMs>` | add `studySessions.listAll()` to the repository (sessions × material→subject) |
| `extras.resumeBySubject` | `Record<subjectId, { materialId, title, page }>` | latest session per subject |
| `StripClass` gains | `subjectId, slotId, kind, room?, faculty?, batch?, date, status` | `Occurrence` already has them |
| `DeckSubjectModel` gains | `nextClass?: { at, room? }`, `exam?: { id, title, at }`, `lastStudiedAt?`, `units` | model + extras |
| `TodayModel.examsSoon` | exams in the next 14 days for the stepper | model |

Add `id={\`unit-${group.id}\`}` to each unit section in `components/subjects/unit-section.tsx`, so unit ticks can deep-link.

## 3. Order of work (each stage ends with its checks; commit after each)

1. **Foundations.** Tokens (both themes, values from DESIGN_DIRECTION §3), grain, radii, shadows, `--dur-ink`; Newsreader install + `next/font/local`; default theme for *new* users = light (`prefsScript` fallback and `usePrefs.hydrate`; saved prefs untouched); new motion tokens in `lib/motion.ts`; `RevealText`, `useMagnetic` wrappers. *Check:* `check-contrast.mjs` passes; screenshots of every route in both themes show no broken colours (onboarding, Today, Subjects, Subject, Study, Schedule, palette, dialogs).
2. **Dashboard structure.** New `TodayView` layout with existing components dropped into the new slots; header redesign; footer rail; responsive grid. *Check:* onboarding → Today assembly still flies (watch it; e2e onboarding passes); no CLS.
3. **Register.** Rows, contour, morph link to `/subjects/[id]`, expand preview, quick-add for Add subject, subject focus store. *Check:* every row opens the right subject with the morph (sample `document.getAnimations()` for `::view-transition-group(subject-…)`); keyboard: Tab to row, Enter opens, → expands, Esc collapses.
4. **Exam experience.** Exam card, stepper, unit ticks + popovers + deep links, CTA label change, magnetic CTA, BorderBeam removal. *Check:* marking a PDF revised in Study Mode updates the ticks and CTA when you return; stepper cycles with ←/→.
5. **Ribbon + Dial.** Ribbon scale, Now bookmark, elapsed fill, popovers with Skipping today (+Undo) and Edit in Schedule, roving focus, Day/Week (+`D`/`W`); Day Dial with arcs linked to the same popovers. *Check:* skipping a class greys it in Ribbon and Dial and the Pulse stops counting down to it; Undo restores it.
6. **Ledger.** One panel, filters with counts, check-draw completion, Undo, row popover with Edit. *Check:* complete → undo → complete leaves correct data (repository read); filters update counts live.
7. **Navigation + transitions.** Icon nav, theme toggle with reveal, shortcuts + `?` sheet, entrance orchestration. *Check:* entrance plays once per session, never in flight, never with reduced motion; shortcuts ignored while typing in an input or the notes editor.
8. **Responsive.** Tablet and phone layouts (Dial hidden on phone, Ribbon scrolls with Now centred, rows full width, rail stacks). *Check:* 375, 768, 1024, 1440 widths; no horizontal page scroll.
9. **Performance + accessibility.** Zero infinite animations on idle Today; hover-sweep across the Register stays under 16.7 ms frames; axe-style pass (labels, focus order, popover focus return); reduced-motion walkthrough. *Check:* numbers in the PR description.
10. **Polish.** Compare against the reference image and the anti-pattern list; update `docs/MOTION.md`, `docs/MOTION-INVENTORY.md`, `docs/DECISIONS.md` (light-first default, Newsreader, BorderBeam retired, Lamplight dark); refresh `npm run shots` (update `e2e-shots/capture.spec.ts` for any renamed controls).

## 4. Testing requirements

- **Unit (Vitest):** extras additions (units per subject/exam incl. whole-subject syllabus, last studied, resume per subject), model additions (`examsSoon`, enriched `StripClass`/`DeckSubjectModel`), contour determinism (same id → same paths, different ids differ), focus store, entrance gate logic.
- **E2E (Playwright, extend `e2e/`):** new `e2e/today.spec.ts`: register row opens its subject; expand shows units; Ribbon popover → Skipping today → Undo; deadline complete → Undo; ledger filter counts; theme toggle persists across reload; `?` shortcuts sheet; Day/Week via `D`/`W`. Existing 7 flows must still pass (update selectors only if markup text changed, e.g. the ⌘K button label).
- **Visual:** after each stage, screenshot Today at 1440/1024/768/375 in light and dark, with and without exam season (seeds on `/dev/pulse`: "8 subjects · 3 exams", "Quiet", "Fresh", "1 subject"). Inspect them, don't just generate them.

## 5. Risks and mitigations
| Risk | Mitigation |
|---|---|
| Onboarding hand-off breaks (layoutIds move) | Keep `subjectLayoutId` on the Register item root and the timeline's `TIMELINE_LAYOUT_ID`; test onboarding first after stage 2 |
| View-transition name clashes (Today row and Subjects card share `subject-<id>`) | Only one route is visible at a time (Next keeps hidden routes `display:none`); verify no duplicate-name console errors |
| Linked highlighting causes re-renders | Root attribute + CSS only; profile with React DevTools highlight updates |
| Newsreader at small sizes | Use the `opsz` axis (auto) and wght 450–500 for titles; never below 16 px |
| Light-first surprises existing users | Only the *fallback* changes; saved preference wins |
| Scope creep into other screens | Tokens only outside Today/header this round; list follow-ups in DECISIONS |

## 6. Handoff summary for Sonnet (read this first)

Implement the Today dashboard redesign described in `docs/redesign/*`, in the 10 stages above, committing after each. You are building **the Almanac**: parchment paper, ink text, Newsreader serif, pigment subject colours, hairline rules, one live illustration (the Day Dial). The dashboard is: Masthead (greeting + Day Dial) → Exam card (countdown, stepper, unit ticks, magnetic Revise next) → Ribbon timeline (Now bookmark, elapsed fill, class popovers with Skipping/Undo) → Register (subject rows that morph into their subject page and expand in place) + Ledger (exams + filtered deadlines with check-draw and Undo) → Footer rail (Continue + storage). Hovering any subject lights it up across the page via one root attribute.

Add only `@fontsource-variable/newsreader` and `@radix-ui/react-popover`. Use Motion for in-page motion, Motion+ (`RollingNumber`, new `RevealText`, new `useMagnetic`) through `components/motion/`, React view transitions for the row → subject morph and the theme reveal. No GSAP, Three.js, Lottie or copied component kits. Retire `BorderBeam` and the infinite timeline glow: zero looping animation on Today.

Keep `TodayView`'s props and the onboarding `flight` hand-off working, keep every existing behaviour, keep tests green, and verify by looking at real screenshots in both themes and four widths after every stage. Don't claim anything works without testing it.

Model: Sonnet 5.5, effort High. Run e2e and screenshot capture outside the sandbox (they need port binding and a Chrome launch).
