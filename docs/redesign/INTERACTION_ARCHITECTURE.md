# Cadence redesign — Interaction architecture

Every interaction below is wired to real data that already exists (or is added to `loadTodayExtras`, listed in the plan). Nothing is decorative-only. Each entry gives: **trigger → behaviour → data → keyboard/a11y**.

## 0. Shared state: subject focus ("linked highlighting")

The organising idea of the new dashboard: **pointing at a subject anywhere lights it up everywhere.**

- Store: `lib/today/focus.ts`, a tiny Zustand store `{ subjectId: string | null; source: "dial" | "ribbon" | "register" | "ledger" | null; set(id, source); clear() }`.
- Writers: hover or focus on a Dial arc, Ribbon block, Register row, Ledger row (exam/deadline with a subject). Leaving clears after 80 ms (so moving between linked items doesn't flicker).
- Readers: every subject-tinted element. Matching elements keep full strength and gain a 1.5 px subject-colour outline/underline; non-matching subject elements fade to 0.45 opacity. Neutral elements (headers, footer) are unaffected.
- Implementation: write `data-subject-focus="<id>"` on the dashboard root and style with CSS attribute selectors (`[data-subject-focus]:not([data-subject-focus=X]) [data-subject]:not([data-subject=X])`). No React re-render of the whole tree on hover: only the root attribute changes.
- Touch: the first tap focuses and shows the item's preview; the second tap opens it.
- Screen readers: no announcement (pure visual aid); every item still has its own accessible name.
- Reduced motion: opacity changes instantly (no fade).

## 1. Masthead

| Element | Trigger | Behaviour | Data |
|---|---|---|---|
| Greeting | First visit of the session | Words rise and un-blur in sequence (Motion+ `AnimateText`, by word) | `greetingFor(hour)`, user name |
| Date + summary line | — | Static; italic Newsreader date, summary below | `model.summary` |
| **Day Dial** | Always | Half-circle 08:00–20:00 (or the timetable's range). Classes = arcs in subject colours (past at 40% opacity, current filled to elapsed %), deadlines due today = small diamonds on the outer rim, now = sun glyph moving along the arc (updates with the app clock, ~every 10 s, spring) | `model.classes`, `model.pins`, `now` |
| Dial arc | Hover / focus (arcs are `role="button"`, tabbable) | Writes subject focus; tooltip "Signals & Systems · 12:14–13:30 · B204"; Enter opens the same popover as the Ribbon block | occurrence |
| Dial (no timetable) | — | Arc drawn faint with a single caption "Build your week →" linking to /schedule | `hasTimetable` |

## 2. Exam ledger card (exam season: nearest exam ≤ 7 days; else hidden as today)

| Element | Trigger | Behaviour | Data |
|---|---|---|---|
| Countdown | Every minute | `RollingNumber` digits roll; switches to `hh h mm m` inside 48 h (existing rule) | `season.at`, `now` |
| Exam stepper `‹ 1 of 3 ›` | Click / ←→ when the card is focused | Cycles through exams in the next 14 days. Card content cross-fades and slides 12 px in the travel direction (`AnimatePresence` custom direction); countdown rolls to the new value | `model.exams` |
| Unit ticks | Hover/focus a tick | Popover: "Unit 5 · 2 of 4 PDFs revised · Next: Lecture 9"; ticks are filled proportional to that unit's revised share | **new** `extras.examUnits[examId]` |
| Unit tick | Click | Navigates to the subject page, scrolled to that unit (`/subjects/[id]#unit-<groupId>`; add `id="unit-<groupId>"` to unit sections) | groupId |
| Revised count "4 of 6 units" | Data changes (e.g. a PDF marked revised elsewhere) | Number rolls; the newly completed tick fills with a short ink sweep (scaleX 0→1 from the left, 420 ms) and the CTA label changes with `AnimateText` | live query |
| **Revise next →** | Click / Enter | Opens Study Mode on the next material (existing `next`); magnetic pull on pointer hover | `season.next` |
| "How did it go?" chip | After the exam time passes | Existing behaviour retained | — |

Colour: CTA is `--accent` normally, `--accent-terracotta` when the exam is ≤ 7 days, `--urgency-now` text accents when ≤ 1 day (temperature, not alarm).

## 3. The Ribbon (timeline)

| Element | Trigger | Behaviour | Data |
|---|---|---|---|
| Scale | — | Major ticks per hour with mono labels, minor ticks per 15 min (SVG, 1 px) | range |
| **Now bookmark** | Clock tick | A vermilion tab "Now 12:41" hanging from the top rule with a 1 px line down; position springs to the new time (no loop) | `now` |
| Class block | Always | Subject glyph + name + `12:14–13:30`; past blocks muted; the current block shows an elapsed fill (left→right, subject colour at 18%) that advances with the clock | occurrences |
| Class block | Hover / focus | Writes subject focus; block lifts 2 px with shadow L2 | — |
| Class block | Click / Enter / Space | **Popover** (Radix): subject, kind (Lecture/Lab), time, room, faculty, batch, A/B; actions: *Open subject*, *Skipping today* (calls existing `slotExceptions.cancel`, block greys out with "Skipped" and an Undo in the popover for 6 s), *Edit in Schedule* | slot + occurrence |
| Deadline pin | Hover / click | Tooltip / popover with title, due time, *Mark done* | deadlines due today |
| Day ↔ Week | Segmented control or keys `D` / `W` | Ribbon cross-fades into the week grid (existing `WeekGrid`, restyled as 7 thin ribbons); height animates with layout | `model.week` |
| Keyboard | Ribbon focused | Roving tabindex: ←/→ move between blocks in time order, Home/End first/last, Enter opens popover, Esc closes | — |

## 4. The Register (subjects)

| Element | Trigger | Behaviour | Data |
|---|---|---|---|
| Row (collapsed) | — | Pigment swatch bar · glyph seal (existing `GlyphRing` with coverage) · serif name · meta line ("Next: Fri 17:00" or "Last studied 2 days ago" or "Exam in 3 days") · percent (`RollingNumber`) · hairline progress rule · chevron | `DeckSubjectModel` + **new** `lastStudiedAt`, `nextClassAt` |
| Row | Hover (pointer, 140 ms intent delay) / focus-within | Writes subject focus; contour texture fades up to 8%; chevron nudges 2 px | — |
| Row | Click on the row body / Enter | Navigates to `/subjects/[id]` with the **shared-element morph** (row ↔ subject header, same `subjectTransitionName(id)` as the Subjects grid). This fixes today's bug where every card links to `/subjects`. | id |
| Expand toggle (the chevron, or `→` key) | Click / Space | Row expands in place (Motion `layout`, height spring): unit progress chips (each unit's revised/total), next class (time + room), next exam (countdown), last PDF opened with **Resume** button. Only one row open at a time; `Esc` collapses | **new** `extras.subjectUnits`, resume per subject |
| Add subject (last cell) | Click | Opens the existing quick-add Subject dialog (not a link to /subjects) | `useShell.setQuickAdd("subject")` |
| Empty state (no subjects) | — | Ghost register of three outlined rows + "Add your first subject" | — |
| Onboarding flight | `flight` prop | Rows keep `layoutId={subjectLayoutId(id)}` so the onboarding chips still fly into them (see hard constraints) | — |

## 5. The Ledger (exams + deadlines, right column)

| Element | Trigger | Behaviour | Data |
|---|---|---|---|
| Section heads "Exams" / "Deadlines" | — | Mono small-caps + count (`RollingNumber`); "View all →" to /schedule tabs | counts |
| Exam rows | Hover/focus | Subject focus; countdown | `railExams` |
| Filter | Segmented `All · Overdue · This week` with live counts | List re-filters with `AnimatePresence mode="popLayout"`; rows slide/settle | deadlines |
| Deadline checkbox | Click / Space | Custom check: box fills, tick draws (`pathLength` 0→1, 220 ms), title strikes (existing), after 450 ms the row collapses and others settle; inline "Marked done · Undo" for 6 s (existing behaviour kept, restyled) | `deadlines.setDone` |
| Deadline row body | Click | Popover with note, subject, due date; *Edit* opens the Schedule deadline dialog via `setQuickAdd`-style host (edit mode) | deadline |
| Ordering | — | Overdue first (vermilion), then by due time; "today" items get an ochre time | — |

## 6. Header and navigation

| Element | Behaviour |
|---|---|
| Wordmark | "Cadence" in Newsreader with a small four-point star (the ✦ from the reference, drawn as SVG); hovering the star turns it 45° once (spring) |
| Nav (Today · Subjects · Schedule) | Icons + labels; the active pill slides (existing `layoutId`), icons get a 1 px stroke-weight increase when active |
| ⌘K button | "Search or jump" + `⌘K` kbd; opens the existing palette (now with search + quick add) |
| Theme toggle (new, header) | Sun ↔ moon icon morph; the theme change uses `document.startViewTransition` with a clip-path circle growing from the button (450 ms); reduced motion → instant swap. Uses the existing `usePrefs.setTheme` |
| Pulse | Unchanged behaviour; restyled to paper tokens |
| User menu | Unchanged (Backup, Reduce motion, etc.) |
| Shortcuts | `⌘K` palette · `G` then `T`/`S`/`C` go to Today/Subjects/Schedule · `D`/`W` Day/Week on Today · `?` opens a shortcuts sheet (Radix Dialog, lists all keys). Single-letter keys are ignored while typing in inputs/editors. |

## 7. Footer rail

Left: Continue (existing resume) with **Resume** CTA (magnetic). Right: storage status (existing `StorageBadge` logic, restyled inline). One rail, hairline top rule, sticky at the bottom on desktop only when the page is taller than the viewport (CSS `position: sticky`).

## 8. Entrance (first view per session)

Orchestrated once per browser session (`sessionStorage` flag `cadence:today-entered`); later visits render instantly (people return to Today many times a day). Skipped entirely when `flight` (onboarding assembly) is active, and under reduced motion. Sequence and timings are in `ANIMATION_SYSTEM.md §3`.

## 9. Accessibility checklist (applies to everything above)
- Every interactive SVG part is a real focusable element with `role="button"` and an `aria-label`, or is `aria-hidden` with an equivalent control elsewhere (Dial arcs mirror Ribbon blocks).
- Popovers: Radix Popover (focus moves in, Esc returns focus to the trigger).
- Linked highlighting is never the only way to get information.
- Colour is never the only signal: overdue has the word "overdue", current class has "now".
- Touch targets ≥ 40 px on phones; hover-only content has a tap path.
- All animations honour `useMotionAllowed()` / `useTransition()`; view transitions collapse to ~0 ms via the existing CSS.
