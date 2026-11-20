# Cadence redesign — Design direction

Stage 1 output (Opus, 2026-11-21). Read with `INTERACTION_ARCHITECTURE.md`, `ANIMATION_SYSTEM.md`, `DEPENDENCY_EVALUATION.md` and `IMPLEMENTATION_PLAN.md`. Reference image: Sid's warm-light dashboard mock (ivory background, serif greeting, terracotta "Revise next", subject register with progress bars, campus engraving top-right).

## 1. What the reference gets right, and where we go further

| Reference does well | We keep | We take further |
|---|---|---|
| Warm ivory paper, serif greeting, mono numerals | Yes: this becomes the default look | A real paper system: three paper weights, a 2% grain, ink-coloured text, hairline rules instead of boxes where possible |
| Terracotta primary action | Yes, but as **urgency temperature**, not a fixed brand colour: the CTA warms as the exam nears | The whole page warms subtly in exam season (already a Cadence idea: "temperature, not alarm") |
| Subject rows with icon, next class / last studied, %, bar | Yes: a *register*, not a card grid | Each row opens in place into a preview (units, next class, exam, Resume), and hovering a subject lights it up across the whole page |
| Timeline with "Now" pin and full time ranges | Yes | Classes become real controls (popover with room, faculty, Skip, Open), the class in progress fills as time passes, the Day Dial in the masthead mirrors it |
| Exams + deadlines in one side panel | Yes, as one "ledger" with rules between sections | Filters (All · Overdue · This week) with live counts; completion draws a check and the list settles |
| Engraved campus illustration | The *spirit* (engraved line art, one vignette per screen) | Decoration that **carries data**: the masthead vignette is a sundial/"Day Dial" that shows today's classes and where the sun (now) is. A static building would be the generic part of the mock |
| Bottom bar: Continue + storage | Yes | Merge the existing storage badge into it (one footer rail) |

Deliberately **not** copied: the notification bell (the Pulse is Cadence's notification centre; a bell would duplicate it), a search *field* (⌘K is a palette; the header button opens it), and the raster campus building (an asset we can't theme, animate or explain).

## 2. Identity: "The Almanac"

Cadence is a time-first study tool. Its visual identity should look like a beautifully set scholar's almanac: a book that tells you what the day holds.

- **Paper and ink.** Warm ivory pages, near-black ink with a brown cast, pigment colours for subjects (vermilion, ochre, sage, viridian, slate, indigo, lavender, plum, sienna). No neon, no glass, no gradients except the faint season warmth.
- **Rules, not boxes.** Hairline rules, small-caps mono labels and generous margins do the grouping. Cards are reserved for things you can pick up (subjects, the exam). Panels never nest inside panels.
- **Engraving, not illustration.** One line-art vignette per screen, drawn in strokes with `currentColor`, so it themes and can draw itself in. The vignettes are diagrams of something real (the day, the exam's units), never clip-art.
- **Measured time.** Every time axis looks like a precise instrument: tick marks, a ruler scale, a "Now" bookmark. This is the motif that makes Cadence recognisable on any screen.
- **Quiet motion.** Things settle like paper on a desk: short, damped springs; ink drawing in; nothing loops on the dashboard. Study Mode stays still.

Signature elements (these should be recognisable in a thumbnail):
1. **The Day Dial**: a half-circle sundial in the masthead. The day's hours run along the arc, classes are inked arcs in subject colours, a small sun marks now. It is the dashboard's one illustration, and it is live.
2. **The Ribbon**: the full-width timeline styled as a measuring scale (major/minor ticks, mono hour labels) with a vermilion "Now" bookmark tab.
3. **The Register**: subjects listed like a ledger with pigment swatches, serif names and a hairline progress rule.
4. **Subject seals**: each subject's glyph sits in a thin ring (existing `GlyphRing`) plus a faint procedural "contour" texture unique to that subject (seeded by its id), so no two cards look the same and no image assets are needed.

## 3. Colour

All values verified for WCAG AA with the project's OKLCH→sRGB maths (results in the plan). Keep the existing token **names**; change values. The `scripts/check-contrast.mjs` format (`--name: oklch(...)`) must be preserved.

### Light — "Parchment" (new default)
| Token | Value | Role |
|---|---|---|
| `--bg` | `oklch(0.975 0.012 80)` | the desk (≈ #FAF5EC) |
| `--surface-1` | `oklch(0.99 0.006 85)` | paper laid on it: cards, ledger |
| `--surface-2` | `oklch(0.955 0.014 80)` | pressed/hover, sunken wells |
| `--surface-3` | `oklch(0.93 0.016 78)` | menus, popovers |
| `--border` | `oklch(0.45 0.03 60 / 0.14)` | hairline |
| `--border-strong` | `oklch(0.45 0.03 60 / 0.24)` | rule |
| `--text` | `oklch(0.24 0.02 55)` | ink (16:1) |
| `--text-muted` | `oklch(0.45 0.02 60)` | 7.0:1 |
| `--text-faint` | `oklch(0.53 0.02 65)` | ≥ 4.65:1 on every surface |
| `--accent-terracotta` | `oklch(0.56 0.15 40)` | CTA in exam season; `--accent-fg` on it 4.8:1 |
| `--urgency-near` | `oklch(0.56 0.12 70)` | ochre |
| `--urgency-now` | `oklch(0.53 0.17 32)` | vermilion: Now pin, overdue |

Subject pigments (light), all ≥ 3.6:1 as strokes on `--surface-1`:
`oklch(0.56 0.15 32)` vermilion · `0.62 0.12 72` ochre · `0.56 0.09 128` sage · `0.55 0.08 165` viridian · `0.55 0.08 205` teal · `0.53 0.09 245` slate · `0.50 0.11 278` indigo · `0.55 0.10 308` lavender · `0.50 0.12 345` plum · `0.53 0.10 55` sienna.

Field accents (iris/terracotta/rose/teal) stay as a system but are re-tuned to the same "ink" lightness (L≈0.48–0.56, C≤0.15) so none of them glows on paper.

### Dark — "Lamplight" (replaces the cool blue "Ink")
Same structure, warm instead of blue-black: `--bg oklch(0.17 0.012 60)`, `--surface-1 0.205`, `--surface-2 0.24`, `--surface-3 0.275` (same hue/chroma), text `oklch(0.94 0.012 80)` / muted `0.77 0.015 75` / faint `0.66 0.015 70`, accent terracotta `oklch(0.74 0.13 45)` with `--accent-fg oklch(0.18 0.02 45)` (7.8:1), subjects at L 0.74 with 85% of the light chroma (≥ 7.4:1). Theme switching, the toggle and saved preferences keep working exactly as now.

### Texture and depth
- **Grain:** a static SVG `feTurbulence` noise as a `background-image` on `body` at 2–3% opacity (light) / 3–4% (dark). One data-URI, no runtime cost.
- **Shadows (light):** warm, short and soft: `0 1px 0 oklch(1 0 0 / .7) inset, 0 1px 2px oklch(0.4 0.03 60 / .06), 0 10px 28px -18px oklch(0.4 0.04 60 / .30)`. Dark keeps today's darker shadows.
- **Radius:** chips 6, cards 10, panels 14 (down from 12/18). Fewer, smaller curves read as "set in type", not "SaaS".

## 4. Typography

| Role | Face | Size / settings |
|---|---|---|
| Display (greeting) | **Newsreader** (variable, opsz 6–72, wght 200–800, italics) | 56–68 px, wght 420, `opsz` auto, −0.02em, line-height 0.98 |
| Section serif (exam subject, panel titles) | Newsreader | 22–28 px, wght 450 |
| Card / row titles | Newsreader | 18–19 px, wght 480 (text optical size keeps it crisp) |
| Countdown numerals | Newsreader lining tabular figures | 72–84 px, wght 380; units ("d", "h") in Geist Mono 14 px |
| UI text | Geist Sans | 15 / 13 px |
| Labels, times, counts | Geist Mono | 11.5 px uppercase, tracking 0.14em; times 13 px tabular |

Newsreader replaces Instrument Serif everywhere (one serif family, not two). It is OFL, self-hosted through `@fontsource-variable/newsreader` + `next/font/local` (the app must stay offline-capable; no Google Fonts). Italic Newsreader is the only "flourish": used for the date line under the greeting and for empty-state captions.

## 5. Layout (desktop ≥ 1200 px; max content width 1240 px)

```
┌ header: Cadence ✦ | Today · Subjects · Schedule (icons) | ⌘K "Search or jump" | ☀︎/☾ | Pulse | user ┐
│ MASTHEAD   Good morning, Sid.                                     ╭── Day Dial ──╮      │
│            Thursday 21 November · two classes and one submission   (live sundial)        │
│ EXAM LEDGER CARD  (season only)  subject · date │ 03 d 05 h │ unit ticks + Revise next → │
│ THE RIBBON  08 ──┬── 10 ── [Now▾] ── 12 ── … ── 20     [Day | Week]                      │
│ ┌ THE REGISTER (2 columns of subject rows) ┐  ┌ LEDGER: Exams · Deadlines (filters) ┐    │
│ └──────────────────────────────────────────┘  └──────────────────────────────────────┘    │
│ FOOTER RAIL: ● Continue · Thermodynamics — Unit 4 · p.37  [Resume →]  |  ✓ Stored on this device · Back up │
└────────────────────────────────────────────────────────────────────────────────────────────┘
```

- Tablet (768–1199): register 1 column beside the ledger stacks below it; Dial shrinks to 160 px.
- Phone (< 768): Dial hidden (its information is in the Ribbon); Ribbon scrolls horizontally with Now centred; register 1 column, rows expand to full width; ledger follows; footer rail becomes two stacked rows. 16 px side gutters, no horizontal page scroll.

## 6. Other screens (this round is the dashboard; these inherit tokens only)

Subjects, Subject space, Schedule, Study Mode and onboarding get the new tokens and fonts automatically (they already read the variables). No layout changes there this round, except:
- Study Mode keeps `--paper` as is; its chrome picks up the warm tokens. Still no ambient motion.
- Onboarding's assembly lands on the redesigned Today, so `TodayView` must still render inside onboarding (see the plan, "Hard constraints").

## 7. Anti-patterns (review every PR against these)

No glassmorphism. No gradients on surfaces (the season warmth is the only one). No orbiting beams or shimmering borders (the current `BorderBeam` retires from Today). No looping animation on the dashboard. No more than one illustration per screen. No card inside a card. No emoji. No new accent colours outside the token set. No copy like "Great job!".
