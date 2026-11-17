# CADENCE — Product & Technical Blueprint

> Working name: **Cadence** (a study platform that runs on the rhythm of your week). Rename freely; nothing depends on it.
> Author role: Planner (Opus). Executor: Sonnet. No production code in this document.
> Date: 2026-11-16

---

## 0. The one idea that holds this together

Notion is **document-first**: everything is a page in a tree, and time is an afterthought (a date property).
Cadence is **time-first**: the spine of the product is *your academic week* — classes, deadlines, exams — and subjects and materials hang off that spine.

Everything else follows from this:

- The home screen is not a page list. It is **"Today"**: a living timeline with a *Now* line moving across it.
- Reminders are not a feature in a corner. They live in one persistent element, the **Pulse** — a small capsule at the top of every screen, including study mode, that always knows what's next.
- Subjects are not folders. They are **identities**: each has a color, a glyph, an exam date, a countdown and a progress state, and they show up wherever time does.

If a design decision doesn't serve "know what's next, then get into deep focus", cut it.

---

## A. Product & UX Strategy

### A1. How we differentiate from Notion

| Dimension | Notion | Cadence |
|---|---|---|
| Organizing principle | Page tree | Time (week/semester) + subjects |
| Home | Last-opened page / sidebar | "Today": timeline + exam countdowns + subject deck |
| Visual | Flat, neutral, typographic, white | Dark-first "ink" surfaces, depth through light, subject color identities |
| Navigation | Left sidebar tree | 3 destinations + ⌘K command bar + spatial transitions (cards grow into screens) |
| Blocks | Infinite flexible blocks | Opinionated objects (Subject, Material, Session, Exam, Deadline) with a flexible notes editor *inside* them |
| Motion | Almost none | Meaningful motion everywhere: shared-element transitions, springs, living widgets — but motion *recedes* in focus contexts |
| Reminders | None natively | Built-in, contextual, escalating (ambient → glance → nudge) |

**Rule for the executor:** never build a left sidebar with a nested page tree. Never use a plain white canvas with grey sidebar. Those two things alone make anything read as "Notion clone".

**Where we deliberately keep Notion-like depth:**
- Notes editor with slash commands, headings, lists, checklists, code, math (KaTeX), callouts, embeds.
- Materials inside a subject can be grouped, tagged, reordered, and filtered (a light "database" — not a general-purpose one).

### A2. Information architecture

Three top-level destinations. That's it.

```
Today            (home — timeline, exams, subject deck, deadlines)
Subjects         (grid of subjects → Subject space → Material → Study Mode)
Schedule         (week view timetable editor, exams list, deadlines list, semester settings)

Global, everywhere:
  Pulse          (persistent next-up capsule, top center)
  ⌘K Command     (search subjects/materials/notes, quick-add deadline/exam, jump to study)
  Quick Add (+)  (deadline, exam, material upload, subject)
  Profile/Settings (branch, semester, appearance, notifications)
```

Object hierarchy the user perceives:

```
Me (branch, discipline, year, semester)
 ├── Subjects
 │    ├── Materials (PDFs, grouped into Units/Modules)
 │    │     └── Notes (one note doc per material, plus free subject notes)
 │    ├── Exams (one or more: midterm, final, viva, jury)
 │    └── Deadlines (assignments, submissions, labs records)
 └── Timetable (weekly slots → each linked to a Subject)
```

Depth is capped at 3 levels (Subjects → Subject → Material). No infinite nesting.

### A3. Emotional tone — "calm focus + energy of progress"

Two modes, one brand:

- **Orient mode** (Today, Subjects, Schedule): energetic. Motion is present, color is confident, widgets breathe, progress is celebrated (rings fill, streaks tick, a completed deadline collapses with a satisfying spring).
- **Focus mode** (Study Mode): quiet. Color desaturates, motion drops to near-zero, the PDF and the notes own the screen. The Pulse shrinks to a dot.

The transition between them *is* the product's signature moment: you tap a material, the card expands and the world dims around it, the noise falls away, and you're in.

Voice/copy: short, warm, a little dry. "3 days to Thermo. You've covered 4 of 6 units." Not "🎉 Great job!!!". No exclamation-mark spam, no mascot.

---

## B. Detailed User Flows

### B1. New user onboarding (target: under 60 seconds to a populated dashboard)

**Challenge to the brief:** the example branches ("Engineering, Architecture, Design, VR, B.Tech") mix three different things — fields (Engineering), degrees (B.Tech) and specializations (VR). Use a clean taxonomy:

```
Field        → Engineering, Architecture, Design, Sciences, Commerce/Management, Medicine, Law, Arts & Humanities, Other
Discipline   → (per field) e.g. Engineering: CSE, ECE, Mechanical, Civil, Aerospace, Chemical, Electrical, AI/ML, Other
               Design: Product, Communication, UX/Interaction, Fashion, Game/XR (VR lives here or under CSE as a track)
Degree       → optional chip: B.Tech / B.E. / B.Arch / B.Des / B.Sc / M.Tech / ...
Year/Semester→ Year 1–5, Semester 1–10
```

**Second challenge:** branch selection must *change something concrete*, otherwise it's theatre. It drives:
1. **Seeded subjects** — a pre-checked list of typical subjects for that discipline + year (user unticks/edits). This is the main payoff.
2. **Vocabulary** — Architecture sees "Juries" and "Sheets", Design sees "Crits" and "Studios", Engineering sees "Labs" and "Practicals". Deadline types adapt.
3. **Default accent** — each field gets a default brand accent (user can change).
4. **Empty-state copy and examples.**

**Flow:**

1. **Arrival (0–4s).** Dark screen. A thin horizontal line draws across the center (the "timeline"), ticks appear on it like hours, then the wordmark settles above it. One line: "Let's set up your semester." Button: *Begin*. (Skippable after 1s; never block on animation.)
2. **Name.** Single field, large type. "What should we call you?" Enter to continue.
3. **Field.** 8–9 large tiles in a loose grid, each with an animated glyph (gear rotating slowly for Engineering, a compass arc drawing for Architecture, a pen stroke for Design...). Hover: tile lifts, glyph animates, accent color bleeds into the tile edge. Select: the other tiles fall away; the chosen one shrinks and docks to the top-left as a "breadcrumb chip".
4. **Discipline.** Chips fan out from the docked tile. Includes a prominent *"Keep it broad"* option. Optional degree chip row below.
5. **Year & semester.** Two segmented scrubbers (Year 1–5, Sem 1–10). Optional institution name (free text, for display only).
6. **Your subjects.** Pre-filled checklist from the seed catalog (6–9 subjects), each with an auto-assigned color and glyph. Inline rename, add custom, untick. Minimum 1.
7. **Timetable (optional).** Three cards: *Build it now (2 min)*, *Upload a photo* (Phase 2: parsed; MVP: used as a tracing reference), *Later*. Plus "Any exams coming up?" quick-add row (subject + date).
8. **Assembly transition (the money shot, ~1.2s).** Subject chips from step 6 lift, fly along curved paths, and land into their slots on the dashboard's subject deck; the timeline from the arrival screen slides up and becomes the Today timeline; the Pulse drops in from the top. The dashboard is already populated — never an empty screen.

Rules:
- Back is always available; each step is a single decision.
- Progress shown as the docked breadcrumb chips (Field · Discipline · Year), not a step counter.
- Everything except name, field and ≥1 subject is skippable.
- Reduced motion: replace flights with crossfades.

### B2. Returning user daily flow

1. Open app → **Today** loads with a short staggered entrance (≤500ms total; skipped if opened within the last 30 min).
2. **Greeting line** adapts: "Morning, Sid. 2 classes and one submission today." / near exams: "Thermo in 3 days. Unit 5 and 6 left."
3. Eye lands on the **timeline**: Now line, the current/next class highlighted, deadlines as pins on the line.
4. **Exam Rail** (right column) shows nearest exams with countdowns; the nearest one grows in size as it approaches.
5. Typical actions, each ≤2 clicks: open the next class's subject; continue last study session ("Resume: Thermo — Unit 4.pdf, page 37"); tick off a deadline; quick-add a deadline via ⌘K.
6. Between classes, the **Pulse** quietly counts down to the next one wherever they are.

### B3. Subject → PDF + notes split view

1. Today or Subjects → click subject card → **shared-element transition**: the card expands into the Subject space header (color, glyph, exam countdown, progress ring stay in place and grow).
2. **Subject space** layout:
   - Header: name, exam countdown, coverage ring ("4/6 units revised"), next class of this subject.
   - Body: Materials grouped by Unit/Module (user-defined groups; drag to reorder within and across groups). Each material card: thumbnail of page 1, title, page count, "last read p.37", revision state (Not started / In progress / Revised).
   - Side: subject deadlines, subject exams, free "Subject notes" doc.
   - Drop zone: drag PDFs anywhere on the page to upload; they land in an "Unsorted" group with a gentle pulse until sorted.
3. Click a material → **enter Study Mode**: the card expands to full screen, the world dims, the PDF opens on the left at the last-read page, notes on the right, Pulse shrinks to a dot. ~450ms.
4. Exit (Esc or back) reverses the transition and updates "last read" and time spent.

### B4. How reminders appear in each context

One reminder engine, four presentation levels. The context decides the maximum level allowed.

| Level | Look | Used for |
|---|---|---|
| **Ambient** | Pulse color/fill changes; small dot | Anything upcoming in >30 min |
| **Glance** | Pulse expands on hover/focus to show the next 3 items | User-initiated |
| **Nudge** | Pulse auto-expands for 6s with one line ("Signals lab in 10 min — Room 204"), then retracts | Class in ≤10 min, deadline in ≤2h |
| **Interrupt** | Centered sheet with actions | Only: exam today morning; deadline in ≤30 min not marked done; user-configured alarms |

| Context | Max level by default | Notes |
|---|---|---|
| Today | Interrupt | Also shows everything inline in widgets |
| Subjects / Schedule | Nudge | |
| Study Mode | Nudge (Interrupt only for exam-day + user alarms) | Nudge appears at the top edge, never over the PDF text column; respects focus timer — if a Pomodoro is running, nudges queue until the break unless the class is ≤5 min away |
| OS (app in background/closed) | System notification | MVP: only while a tab is open; Phase 2: push |

Snooze and "I'm skipping this class" are one click on any nudge.

---

## C. Dashboard Design Direction

### Concept 1 — "Timeline River" (RECOMMENDED)

```
┌──────────────────────────────────────────────────────────────────────┐
│                        ( ● Signals · 14 min )   ← Pulse              │
│  Good afternoon, Sid.                                                │
│  Two classes left and one submission. Thermo in 3 days.              │
│                                                                      │
│  08 ──── 10 ──── 12 ─────|NOW|──── 14 ──── 16 ──── 18 ──── 20        │
│  [DSA  ][      ][Maths ]  ┃  [Signals lab   ][      ][ ◆ HW3 due ]   │
│                                                                      │
├───────────────────────────────────────────────┬──────────────────────┤
│  SUBJECTS                                     │  EXAM RAIL           │
│  ┌──────────┐ ┌──────────┐ ┌──────────┐       │  ┌────────────────┐  │
│  │ Thermo ◔ │ │ DSA    ◑ │ │ Signals ◕│       │  │ THERMO   03d   │  │
│  │ exam 3d  │ │ lab Thu  │ │ next 14m │       │  │ ▓▓▓▓░░ 4/6     │  │
│  └──────────┘ └──────────┘ └──────────┘       │  └────────────────┘  │
│  ┌──────────┐ ┌──────────┐ ┌ + ─────── ┐      │  Maths      09d      │
│  │ Maths  ◔ │ │ EVS    ○ │ │ Add      │       │  DSA        14d      │
│  └──────────┘ └──────────┘ └──────────┘       │                      │
│  CONTINUE  ▸ Thermo — Unit 4.pdf · p.37       │  DEADLINES           │
│                                               │  ◆ HW3 today 18:00   │
│                                               │  ◇ Lab record Fri    │
└───────────────────────────────────────────────┴──────────────────────┘
```

- **Timeline** spans the width. Today's slots are subject-colored capsules; the Now line is a thin glowing vertical rule that actually moves (updates every 30s with a smooth tween). Past slots dim to 40%. Deadlines are diamond pins. Horizontal drag/scroll previews tomorrow; a "Week" toggle compresses it to a 7-row strip.
- **Subject deck**: bento-ish grid of subject cards (identity color as a soft gradient edge, not a full fill), coverage ring, one contextual line ("exam 3d" / "next 14m" / "2 deadlines").
- **Exam Rail**: right column, sorted by date. Card size scales with proximity (≤7 days: large with coverage bar; 8–30 days: compact row; >30: collapsed under "Later").
- **Continue** strip: resume last study session in one click.

Why recommended: it puts time literally at the top, is instantly distinct from Notion, and scales from "nothing scheduled" to "exam week" gracefully.

### Concept 2 — "Command Deck" (alternate)

Three vertical columns: **Left** = exam countdown stack (large numerals, Instrument Serif); **Center** = today as a vertical agenda with the Now line horizontal; **Right** = subject deck in a single column with mini-rings. More dashboard-like, denser, better on ultrawide, weaker on narrow laptops and less signature. Keep as fallback if the horizontal timeline tests poorly on small screens.

### Exam-season mode (both concepts)

When any exam is ≤7 days away, Today re-composes itself (animated layout change, not a page swap): the nearest exam becomes a hero card above the timeline with countdown (days → hours on the last day), unit coverage, and a "Revise next: Unit 5" button that drops straight into Study Mode on the first un-revised material. The accent temperature shifts slightly warmer. After the exam date passes, a quiet "How did it go?" chip lets the user archive it.

### Widget behavior ("living widgets", not static lists)

- **Timeline**: Now line moves; the current slot has a slow breathing glow (opacity 0.6↔1, 4s); slots crossing "now" animate from upcoming → active → past.
- **Countdowns**: digits use tabular mono and roll (odometer-style) when they change. Never animate every second in Orient mode — minutes granularity, seconds only in the final hour of an exam-day countdown.
- **Coverage rings**: fill with a spring when a material is marked revised; a brief particle-free glint at completion.
- **Deadlines**: checking one off strikes through, then the row collapses with a layout spring and the list closes the gap.
- **Empty states**: never blank. No timetable → the timeline shows a ghosted example week with "Build your timetable (2 min)". No exams → the Exam Rail shows "No exams yet — add one" with a ghost card.

### Animation & micro-interaction principles

1. **Motion explains space.** Things grow from where you tapped them and return there (shared-element / layout animations). No arbitrary slide-ins.
2. **Fast in, faster out.** Exits ≈ 70% of enter duration.
3. **Springs for anything the user touches; tweens for anything the system does on its own** (Now line, countdown).
4. **Stagger lists by 30–40ms per item, max 8 items staggered**, the rest appear together.
5. **Hover = lift + light**: translateY(-2px), border brightens, shadow deepens one level, 160ms. No scale on large cards (it blurs text); scale ≤1.02 only on small tiles/chips.
6. **Press = 0.97 scale**, 100ms, spring back.
7. **Loading**: skeletons shaped like the real content with a slow left-to-right sheen; PDF thumbnails fade-and-sharpen in (blur 8px → 0). Never a spinner on a full screen.
8. **Motion budget per context**: Orient = full; Study Mode = only direct-manipulation feedback (resize, open, nudge); no ambient animation anywhere near the reading area.
9. **Reduced motion**: respect `prefers-reduced-motion` and an in-app toggle — swap transforms for opacity, disable flights and odometers.
10. **Only animate transform and opacity** (and filter sparingly). Never animate width/height/top/left directly — use layout animations.

---

## D. Study Mode (PDF + Notes)

### D1. Layout

```
┌──────────────────────────────────────────────────────────────────────┐
│ ‹ Thermo · Unit 4.pdf        p.37 / 112    ▢ ▤      ● 25:00   (•)   │ ← slim top bar (auto-hides)
├──────────────────────────────────┬──┬────────────────────────────────┤
│                                  │┃ │  # Unit 4 — Entropy             │
│                                  │┃ │                                 │
│           PDF (pdf.js)           │┃ │  - Clausius inequality ↗p.34    │
│      warm paper, fit-width       │┃ │  > "Entropy of an isolated…"    │
│                                  │┃ │      ↗p.37 (from highlight)     │
│                                  │┃ │                                 │
│                                  │┃ │  /  slash commands, math, code  │
└──────────────────────────────────┴──┴────────────────────────────────┘
                                    ↑ draggable divider (snap 50/50, 60/40, 70/30)
```

- **Default split 60/40** PDF/notes; divider snaps to 50/60/70%, double-click resets. Remember per material.
- **Layouts toggle (▢ ▤)**: Split · PDF only (notes as a slide-over drawer) · Notes only. Keyboard: ⌘\ cycles.
- **Top bar** auto-hides after 2s of reading/scrolling and returns on mouse-near-top or keypress. Contains: back, title, page indicator, layout toggle, focus timer, Pulse dot.
- **PDF pane**: fit-width default, zoom, page thumbnails rail (toggle), text search (⌘F scoped to PDF when focused), highlight with 4 colors, text selection → "Send to notes" (creates a quote block with a page anchor).
- **Notes pane**: rich editor. Every quote/anchor (↗p.37) is clickable and scrolls the PDF to that page/region. Typing `@p` inserts the current page anchor.
- **Revision controls**: "Mark as revised" at the end of the doc and in the top bar menu; feeds the subject's coverage ring.
- **Session tracking**: time spent and pages viewed are recorded per session (shown later on the subject header). No gamified nagging.

### D2. Keeping reminders present without breaking focus

- **Pulse dot** (top-right of the top bar, 10px): color = next item's subject color; a thin ring around it depletes as the next event approaches. Hover → expands to Glance (next 3 items + nearest exam countdown). This is the always-visible, zero-cost presence the brief asks for.
- **Exam chip** inside the top bar left area: "Thermo exam · 3d" in muted text — because you're studying *for* something, the target is always in view. Only shown when the material's subject has an upcoming exam.
- **Nudges** drop from the top edge of the *notes* pane (never over the PDF text), 6s, with *Snooze 10m* / *Skipping* / *Leave now*.
- **Focus timer integration**: if a focus block is running, non-urgent nudges queue and are delivered at the break (shown as "2 updates while you focused").
- **No toasts in the bottom corners**, no red badges, no sound by default in Study Mode.
- **Visual quieting**: the app chrome desaturates to ~30% saturation; the PDF background is warm paper (#F4EFE6 in light; in dark mode the PDF can be shown normally or "dimmed paper" via a filter toggle — never auto-invert, it breaks diagrams).

---

## E. Technical Recommendations

### E1. Stack

| Concern | Choice | Why |
|---|---|---|
| Framework | **Next.js 16 (App Router) + React 19 + TypeScript strict** | Matches Sid's existing stack (LifeOS); great DX; easy Vercel deploy |
| Styling | **Tailwind CSS v4** with CSS-variable design tokens | Tokens in CSS, utility speed |
| Primitives | **Radix UI** (dialogs, popovers, tooltips, menus, slider) — unstyled | Accessibility for free, zero Notion/shadcn look by default |
| Animation | **Motion (motion.dev, formerly Framer Motion)** — `layout`, `layoutId`, `AnimatePresence`, springs | Shared-element transitions are the signature; Motion does them best in React |
| Accent motion | Small **Lottie/Rive optional** for field glyphs in onboarding — or hand-rolled SVG path animations with Motion (preferred: no extra runtime) | |
| PDF | **pdfjs-dist** directly (with a thin wrapper) or **react-pdf**; render pages virtualized (only visible ±2 pages); text layer on for selection/search | Industry standard, free |
| Highlights | Own overlay layer storing `{page, rects[], text}` in PDF coordinates | Avoid heavy paid SDKs (PSPDFKit etc.) |
| Notes editor | **Tiptap (ProseMirror)** with: StarterKit, TaskList, Placeholder, CodeBlockLowlight, Mathematics (KaTeX), custom `PageAnchor` node, slash menu | Notion-grade editing without looking like Notion |
| Drag & drop | **dnd-kit** (sortable within/between material groups, subject deck reorder) | Accessible, works with Motion |
| Split pane | **react-resizable-panels** | Solid, keyboard accessible |
| State | **Zustand** (UI state) + **Dexie live queries** (data) | Simple; no server needed for MVP |
| Persistence (MVP) | **Local-first: IndexedDB via Dexie** — metadata tables + PDF blobs; request `navigator.storage.persist()` | Zero cost, instant, offline, no auth friction during onboarding |
| Persistence (Phase 2) | **Supabase** (Postgres + Auth + Storage) behind the same repository interface; sync = last-write-wins per record with `updatedAt` | Free tier; Postgres fits the relational model |
| Dates / recurrence | **date-fns** + **rrule** (or a small own weekly-recurrence engine) | Timetable recurrence, exceptions |
| Command bar | **cmdk** | ⌘K |
| Notifications | Web Notifications API + in-app engine (MVP); **Web Push via service worker + Supabase Edge Function cron** (Phase 2) | |
| Search | MiniSearch/FlexSearch over subject/material/note text + extracted PDF text (indexed in a Web Worker) | Fast client-side |
| Testing | Vitest (logic: recurrence, reminder engine), Playwright (onboarding, study-mode flows) | |
| Fonts | Self-hosted via `next/font` | |

**Architecture rule:** all data access goes through a `repositories/` layer (SubjectRepo, MaterialRepo, …). UI never touches Dexie directly. This is what makes the Phase 2 Supabase swap a contained job.

### E2. Data model sketch

```
User            id, name, field, discipline, degree?, year, semester, institution?,
                accent, theme (dark|light|system), reducedMotion, createdAt

Semester        id, userId, label ("Sem 5"), startDate, endDate,
                weekRotation (none | AB), holidays: Date[]          ← timetable lives inside a semester

Subject         id, semesterId, name, code?, color (token key), glyph, order,
                credits?, faculty?, archived, createdAt, updatedAt

MaterialGroup   id, subjectId, name ("Unit 4"), order

Material        id, subjectId, groupId?, title, kind (pdf | link | note),
                blobRef (IndexedDB key / storage path), pageCount, sizeBytes,
                lastPage, revisionState (none | in_progress | revised),
                order, createdAt, updatedAt

Note            id, subjectId, materialId? (null = subject notes), doc (Tiptap JSON),
                updatedAt

Highlight       id, materialId, page, rects[] (PDF coords), color, text, noteBlockId?

StudySession    id, materialId, startedAt, endedAt, pagesViewed[], focusBlocks

TimetableSlot   id, semesterId, subjectId, dayOfWeek (0–6), start ("09:00"), end,
                kind (lecture | lab | tutorial | studio | other), room?, faculty?,
                weekFilter (all | A | B), batch?

SlotException   id, slotId, date, type (cancelled | moved | extra), newStart?, newEnd?, room?

Exam            id, subjectId, title ("Midsem"), kind (midterm | final | quiz | viva | jury | practical),
                startsAt, durationMin?, venue?, syllabusGroupIds[] (which units count),
                status (upcoming | done | archived)

Deadline        id, subjectId?, title, kind (assignment | submission | lab_record | project | other),
                dueAt, done, doneAt?, notes?

Reminder        id, sourceType (slot | exam | deadline | custom), sourceId,
                offsetsMin[] (e.g. [10] for classes, [1440, 120] for deadlines),
                channel (in_app | system), snoozedUntil?
```

Notes:
- **Occurrences are computed, not stored**: the reminder engine expands TimetableSlots + exceptions for a rolling 14-day window. Exams and deadlines are one-off.
- Exam `syllabusGroupIds` → coverage ring = revised materials in those groups / total materials in those groups. This is what makes "4/6 units" honest.
- Subject colors are token keys (`subject-3`), not hex, so themes can remap them.

### E3. Timetable photo upload

**Reality check:** university timetables are dense grids with merged cells, abbreviations ("DSA-L", "B2 Lab"), batches and A/B weeks. Generic OCR (Tesseract.js) gets the text but loses the grid structure — it will produce garbage the student has to fix line by line. Don't promise magic.

**MVP — "Trace mode" (free, reliable, still feels smart):**
1. User uploads/takes a photo.
2. The weekly grid editor opens with the photo as a semi-transparent, zoomable, draggable background layer behind it (align by dragging corners to the day/time grid).
3. User "paints" slots: click-drag over a time range → pick a subject chip (from their seeded subjects) → done. Repeating weekly by default. Copy/paste a slot to other days.
4. Abbreviation memory: when they type "DSA" once, it maps to the subject forever.
Target: a full week built in ≤2 minutes.

**Phase 2 — Vision parse + confirm:**
1. Send the image to a vision LLM (Claude) via a server route, with a strict JSON schema: `{ slots: [{ day, start, end, label, room?, kind?, batch?, week? }], unmatchedLabels: [] }`.
2. Map labels to subjects (fuzzy match + ask for unknowns in a single mapping sheet: "DSA-L → Data Structures?").
3. Show the result *on top of the photo* in Trace mode with low-confidence cells outlined amber. User confirms. Nothing is saved without confirmation.
4. Also support **ICS import** (many universities publish calendars) and CSV.
Cost/privacy note: the photo leaves the device in Phase 2 — say so in the UI and keep it optional.

---

## F. Prioritized Implementation Roadmap

### Phase 0 — Foundations (must exist before any feature)
- Design tokens (color, type, spacing, radius, elevation, motion) as CSS variables + Tailwind theme.
- Motion primitives: spring presets, `<Reveal>`, `<Stagger>`, shared-layout helpers, reduced-motion handling.
- App shell: 3 destinations, ⌘K stub, Pulse component (with mock data), theme switch.
- Repository layer + Dexie schema + seed catalog (fields → disciplines → years → subjects).

### Phase 1 — MVP (the product someone would actually use daily)
1. Onboarding flow end-to-end incl. assembly transition.
2. Today dashboard (Timeline River, subject deck, Exam Rail, deadlines, Continue strip, empty states).
3. Subjects grid + Subject space (groups, drag-reorder, PDF drag-drop upload, thumbnails).
4. Study Mode: pdf.js viewer, Tiptap notes, split pane, page anchors, highlights → notes, last-page memory, mark revised.
5. Schedule: week grid editor with Trace mode, exams CRUD, deadlines CRUD, semester dates, A/B weeks.
6. Reminder engine + Pulse (ambient/glance/nudge/interrupt) + system notifications while a tab is open.
7. ⌘K: navigation, search over subjects/materials/note text, quick-add deadline/exam.
8. Exam-season re-composition of Today.

### Phase 2 — Enhancements
- Accounts + sync (Supabase), multi-device.
- Web Push notifications (works with app closed); PWA install.
- Timetable photo → vision parse; ICS/CSV import; ICS export to Google/Apple calendar.
- Full-text search inside PDFs; cross-material search.
- Revision tools: flashcards from highlights, spaced-repetition queue per exam, "what to revise next" planner.
- Focus timer stats, weekly review ("You studied 11h; Thermo coverage 4→6").
- Mobile layout (glance-first: Today + Pulse + deadlines; study mode tablet only).
- Attendance tracking per subject (very relevant for Indian universities' 75% rules — validate with users).

### Polish-first list (first impression)
Polish these to "premium" before widening scope — they are what people see in the first 3 minutes:
1. **Onboarding → dashboard assembly transition.**
2. **Pulse** (its expand/retract, color, countdown ring).
3. **Timeline Now line** and slot state transitions.
4. **Subject card → Subject space → Study Mode** shared-element chain.
5. **Empty states** (ghost week, ghost exam card).
6. PDF first render (thumbnail sharpen-in, no layout jump).

---

## G. Design System Foundations

### G1. Color philosophy

- **Dark-first "Ink"**, with a full light "Paper" theme. Surfaces get lighter as they rise (depth through light, not heavy shadows).
- **One brand accent**, used sparingly (primary actions, Now line, focus rings). Default: **Iris** `oklch(0.72 0.15 275)` (~#8B8CFF). Field defaults can shift hue (Architecture → Terracotta, Design → Coral, Sciences → Teal) but keep the same L/C so contrast holds.
- **Subject identity palette**: 10 hues at matched lightness/chroma in OKLCH (L≈0.74, C≈0.13 on dark; L≈0.58, C≈0.14 on light), hue steps ~36°. Used as soft gradient edges, rings, timeline capsules — never full-bleed backgrounds behind text.
- **Urgency is temperature, not alarm**: exams/deadlines move cool → amber → coral as they approach (`>14d` neutral, `≤7d` amber `oklch(0.80 0.14 75)`, `≤1d` coral `oklch(0.70 0.17 30)`). True red reserved for errors only.
- **Study Mode**: chrome desaturated; PDF on warm paper.

Starting tokens (dark):
```
--bg            oklch(0.15 0.012 265)   ≈ #0D0F14   base
--surface-1     oklch(0.19 0.012 265)   cards
--surface-2     oklch(0.23 0.013 265)   raised / hover
--surface-3     oklch(0.27 0.014 265)   popovers, Pulse
--border        oklch(1 0 0 / 0.08)     1px hairlines
--border-strong oklch(1 0 0 / 0.14)
--text          oklch(0.95 0.005 265)
--text-muted    oklch(0.72 0.01 265)
--text-faint    oklch(0.55 0.01 265)
--accent        oklch(0.72 0.15 275)
--paper         #F4EFE6                 PDF background
```
Light theme mirrors these (bg `oklch(0.985 0.004 85)` warm off-white, surfaces step *down* slightly with stronger borders). All text pairs must meet WCAG AA (4.5:1 body, 3:1 large/UI).

### G2. Typography

| Role | Font | Use |
|---|---|---|
| UI / body | **Geist Sans** | Everything by default |
| Display | **Instrument Serif** | Greeting line, exam countdown numerals, onboarding headlines, subject space titles — the "academic" note |
| Numeric / time | **Geist Mono** (tabular) | Timeline hours, countdowns, page numbers, times |
| Notes body (option) | Geist Sans default; user setting for **Source Serif 4** | Long-form reading/writing |

Scale (rem, 1.25 ratio, 16px base): 0.75 · 0.875 · 1 · 1.125 · 1.375 · 1.75 · 2.25 · 3 · 4 (display only).
Line height: 1.5 body, 1.3 headings, 1.1 display. Letter-spacing: −0.01em ≥1.375rem, −0.02em display. Max measure 68ch in notes.

### G3. Spacing, radius, elevation

- **Spacing**: 4px base → 4, 8, 12, 16, 20, 24, 32, 40, 48, 64, 80. Card padding 20; section gap 32; page gutter 32 (desktop) / 16 (mobile).
- **Radius**: 6 (chips, inputs), 12 (cards), 18 (large panels, Study Mode container), 999 (Pulse, pills). Nested radius = outer − padding.
- **Elevation** (4 levels):
  - L0 page: `--bg`
  - L1 card: `--surface-1` + hairline border
  - L2 hover/raised: `--surface-2` + `0 8px 24px -12px rgb(0 0 0 / .5)`
  - L3 overlay/Pulse/popovers: `--surface-3` + backdrop-blur(16px) + `0 16px 48px -16px rgb(0 0 0 / .6)`
  - Glass (blur) only at L3. Never stack blur on blur.
- **Grid**: 12-column, max content width 1280px; Today right rail 320px.

### G4. Animation language

Springs (Motion `type: "spring"`):
```
snappy   stiffness 420  damping 32  mass 1    → buttons, chips, toggles, press feedback
smooth   stiffness 260  damping 30  mass 1    → cards, panels, layout changes, Pulse expand
gentle   stiffness 160  damping 24  mass 1    → onboarding flights, hero reveals
```
Tweens:
```
ease-out-expo   cubic-bezier(0.16, 1, 0.3, 1)    enters
ease-in-quart   cubic-bezier(0.5, 0, 0.75, 0)    exits
ease-in-out     cubic-bezier(0.65, 0, 0.35, 1)   system-driven (Now line, countdown roll)
```
Durations:
```
micro      100–160ms   hover, press, toggles, checkbox
ui         200–280ms   popovers, menus, nudges, list changes
screen     350–450ms   route/shared-element transitions, Study Mode enter
hero       600–1200ms  onboarding only (skippable)
ambient    3–6s loops  Now-slot breathing; Orient mode only; paused when tab hidden
```
Rules: exits ≈ 0.7× enters · stagger 30–40ms, max 8 · transform/opacity only · everything interruptible · `prefers-reduced-motion` → opacity-only, durations ≤150ms, no loops · 60fps target on a mid-range laptop with a 100-page PDF open (pause ambient animation in Study Mode).

---

## H. Risks & Open Questions

### Risks
1. **"Highly animated" vs "calm focus" tension.** Mitigation: the motion budget per context (C, rule 8). If in doubt, Study Mode wins.
2. **Browser storage for PDFs.** IndexedDB quotas are generous on Chrome but Safari can evict data for unvisited sites, and losing a student's notes is fatal. Mitigation: `navigator.storage.persist()`, a visible "Storage: local on this device" badge, one-click export/backup (zip of PDFs + notes JSON) in MVP; sync in Phase 2.
3. **Reminders when the app is closed** don't work in MVP (no push). A reminder app that misses a class reminder loses trust. Mitigation: be explicit in onboarding ("Reminders work while Cadence is open — install as app / enable push coming soon"); offer ICS export early so they can mirror into their phone calendar.
4. **Timetable complexity** (A/B weeks, lab batches, one-off changes, holidays). Mitigation: model exceptions and week filters from day one (data model already does); UI can expose them gradually.
5. **pdf.js performance** with large scanned PDFs (100MB+). Mitigation: virtualized rendering, worker, render-on-idle thumbnails, a size warning >50MB.
6. **Seed subject catalog quality.** Wrong seeds feel dumb. Mitigation: start with a small, high-quality catalog for Engineering (CSE, ECE, Mech, Civil) and Architecture/Design years 1–4; everything else gets "broad" generic seeds (e.g. "Core 1", "Elective") and the user names them.
7. **Scope creep toward "a Notion"**. Mitigation: no generic databases, no arbitrary page nesting, no sharing/collab in Phase 1–2.

### Open questions (decide before Phase 2; defaults chosen for MVP)
| Question | MVP default |
|---|---|
| Account required? | No — local-first, no login. Accounts in Phase 2. |
| Platform priority | Desktop/laptop web first (≥1280px), tablet usable; mobile = Phase 2 glance view. |
| Product name | "Cadence" placeholder. |
| Audience geography | Indian universities first (semesters, B.Tech/B.Arch/B.Des vocabulary, attendance relevance) — confirm. |
| AI features (summaries, quiz generation from PDFs)? | Out of MVP. Phase 2+ only, opt-in, clearly labelled. |
| Dark vs light default | Dark default, follows system if set. |

---

## Handoff to Executor (Sonnet)

Build in this exact order. Do not start a step until the previous one meets its acceptance check. Keep each step a separate commit.

**Step 1 — Scaffold & tokens**
- Next.js 16 + TS strict + Tailwind v4 + Motion + Radix + Dexie + Zustand + date-fns. App in `~/Claude/cadence`.
- Implement every token in G1–G4 as CSS variables (dark + light), fonts via `next/font` (Geist, Geist Mono, Instrument Serif).
- Build a hidden `/dev/tokens` page showing colors, type scale, elevations, and each spring preset animating a box.
- ✅ Check: both themes pass AA on the tokens page; reduced-motion toggle visibly changes the springs to fades.

**Step 2 — Data layer & seeds**
- Dexie schema exactly per E2; `repositories/` with typed CRUD; seed catalog JSON (field → discipline → year → subjects) for Engineering (CSE, ECE, Mech, Civil), Architecture, Design; generic seeds for other fields.
- Pure-function recurrence expander (slots + exceptions + A/B weeks + holidays → occurrences for a date range) and reminder scheduler, with Vitest tests.
- ✅ Check: tests cover A/B weeks, a cancelled slot, a holiday, and a moved slot.

**Step 3 — App shell + Pulse**
- Three destinations, ⌘K (cmdk) with navigation only, Quick Add stub, Pulse component wired to the reminder engine (ambient/glance/nudge states; interrupt sheet).
- ✅ Check: with a seeded slot 9 minutes away, the Pulse auto-nudges once and retracts after 6s.

**Step 4 — Onboarding**
- Flow B1 steps 1–8 including the field tile animations and the assembly transition into Today (use `layoutId` for subject chips).
- ✅ Check: fresh install → populated Today in <60s of clicking; Back works at every step; reduced motion replaces flights with fades.

**Step 5 — Today dashboard (Concept 1)**
- Timeline River with moving Now line, subject deck, Exam Rail with proximity sizing, deadlines with collapse-on-done, Continue strip, all empty states, exam-season re-composition.
- ✅ Check: looks intentional with 0 data, 1 subject, and 8 subjects + 3 exams; no layout jump on load.

**Step 6 — Subjects & materials**
- Subjects grid, shared-element card → Subject space, material groups, dnd-kit reorder within/between groups, PDF drag-drop upload to IndexedDB, page-1 thumbnails, revision states, coverage ring from exam syllabus groups.
- ✅ Check: upload 3 PDFs, move one between groups, reload — order and files persist.

**Step 7 — Study Mode**
- pdf.js virtualized viewer, Tiptap notes (slash menu, math, code, checklist), react-resizable-panels with snap points, page anchors (`@p`, clickable), highlight → "Send to notes", last-page memory, mark revised, auto-hiding top bar, Pulse dot + exam chip, nudges in the notes pane only, focus timer with queued nudges.
- ✅ Check: a 100-page PDF scrolls at 60fps; clicking ↗p.37 in notes jumps the PDF; exit returns to the same material card.

**Step 8 — Schedule**
- Week grid editor with Trace mode (photo background, align, paint slots, abbreviation memory), exams CRUD (with syllabus groups), deadlines CRUD, semester dates + holidays + A/B toggle.
- ✅ Check: build a 5-day, 25-slot week over a photo in ≤2 minutes.

**Step 9 — ⌘K search, backup/export, polish pass**
- Search over subjects/materials/note text; quick-add exam/deadline from ⌘K; export/import backup zip; storage-persist request + badge.
- Polish pass on the six items in "Polish-first list". Run Playwright on onboarding and study-mode flows.

**Non-negotiables for the executor**
- No left sidebar page tree. No white-canvas Notion look. No full-screen spinners.
- UI never reads Dexie directly — repositories only.
- Every animation has a reduced-motion path.
- Study Mode has no ambient animation and no bottom-corner toasts.
- Never invent product decisions not in this blueprint; if something is undecided, take the MVP default from section H and note it in `docs/DECISIONS.md`.
