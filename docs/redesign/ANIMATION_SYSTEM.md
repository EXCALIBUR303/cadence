# Cadence redesign — Animation system

Extends `docs/MOTION.md` and `lib/motion.ts`; does not replace them. All house rules still apply (Motion+ only through `components/motion/`, a reduced-motion path for everything, no ambient motion in Study Mode, one attention effect per screen, no layout shift).

## 1. Engines (one job each)

| Engine | Owns | Never used for |
|---|---|---|
| **Motion** (`motion/react`) | Springs, `layout`/`layoutId`, presence, SVG `pathLength`, magnetic offsets | Route morphs |
| **Motion+** via `components/motion/` | `RollingNumber` (AnimateNumber), `RevealText` (new wrapper over `AnimateText`), `useMagnetic` (new wrapper over `useMagneticPull`) | Anything Motion does alone |
| **React `<ViewTransition>` + `document.startViewTransition`** | Route-level shared elements (row → subject header, card → Study Mode), the theme reveal | In-page state changes |
| **CSS transitions** | Colour, opacity of linked highlighting, hairlines, `:active` press, grain | Movement of layout |

No GSAP, no WAAPI hand-rolled timelines, no requestAnimationFrame loops.

## 2. Tokens

Keep `springs.snappy` (420/32), `smooth` (260/30), `gentle` (160/24). Add:

| Token | Value | Use |
|---|---|---|
| `springs.settle` | `{ type: "spring", stiffness: 340, damping: 34, mass: 0.9 }` | Rows/cards landing after a reflow (critically damped, no bounce) |
| `springs.press` | `{ type: "spring", stiffness: 600, damping: 30 }` | Press/scale feedback |
| `ink` tween | `{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }` | Line-art drawing (`pathLength`), progress fills |
| `fade` tween | `{ duration: 0.18, ease: "linear" }` | Opacity-only changes |
| `ENTRANCE_STAGGER` | 40 ms, max 8 items | Entrance sequences |

CSS mirrors: `--dur-ink: 700ms`, `--ease-ink: cubic-bezier(.16,1,.3,1)`.

## 3. Dashboard entrance (first view per session)

Total ≤ 900 ms to everything interactive; content is clickable from frame 1 (entrance never blocks input).

| t (ms) | Element | Animation |
|---|---|---|
| 0 | Greeting | `RevealText` by word: y 8→0, opacity 0→1, blur 4→0 px, 40 ms stagger |
| 80 | Date/summary | opacity 0→1, y 4→0 (`smooth`) |
| 120 | Day Dial | arc rule draws (`pathLength` 0→1, `ink`); class arcs draw after it in time order (40 ms stagger); sun fades in last |
| 200 | Exam card | opacity + y 10→0 (`settle`); countdown digits roll from 00 to the value; unit ticks fill left→right (40 ms stagger, `ink`) |
| 280 | Ribbon | scale ticks fade in; blocks rise y 6→0 with 30 ms stagger; Now bookmark drops last (y −8→0, `snappy`) |
| 360 | Register rows | opacity + y 8→0, 40 ms stagger (max 8, the rest together); progress rules fill from 0 (`ink`) |
| 440 | Ledger | opacity + y 8→0 |
| 520 | Footer rail | opacity |

Rules: transform/opacity/`pathLength` only; no element is offset by more than 12 px; nothing scales.
Reduced motion: everything appears at once with a 120 ms opacity fade; numbers show final values.
Skip entirely: `flight` mode (onboarding assembly), and repeat visits in the same session.

## 4. Per-interaction specs

| Interaction | Properties | Transition | Reduced motion |
|---|---|---|---|
| Linked highlighting dim/undim | opacity 1↔0.45, outline colour | CSS 160 ms ease-out | instant |
| Row hover | contour texture opacity 0→0.08, chevron x 0→2 | CSS 160 ms | texture only, no nudge |
| Row expand/collapse | height via `layout`, content opacity | `springs.settle`; content fades 120 ms after open, 80 ms before close | instant height, fade only |
| Row → subject page | shared element (view transition group `subject-<id>`) | existing 450 ms `::view-transition-group(.morph)` | ~0 ms (existing CSS) |
| Exam stepper | x ±12 px + opacity, countdown roll | `smooth`, exit 0.7× | opacity only |
| Unit tick fill (data change) | scaleX 0→1 (transform-origin left) | `ink` | instant |
| CTA label change | `RevealText` swap (old words fade up out, new in) | 240 ms | crossfade 120 ms |
| Ribbon Now bookmark | x position | `snappy` per clock tick | jump |
| Current-class elapsed fill | scaleX = elapsed share | linear, follows clock ticks | same (it's information) |
| Class block hover | y 0→−2, shadow L1→L2 | `springs.press` | shadow only |
| Popover open/close | opacity, y 4→0, scale 0.98→1 | `smooth` / exit 120 ms | opacity |
| Day ↔ Week | crossfade + container `layout` height | `smooth` | instant |
| Deadline check | box fill, tick `pathLength` 0→1, strike, then collapse | 220 ms tick → 450 ms hold → `settle` collapse | strike + collapse, no draw |
| Filter change | rows enter/exit with `popLayout` | `settle`; exits 120 ms | instant |
| Magnetic CTAs | x/y offset ≤ 6 px toward pointer | Motion+ `useMagneticPull` spring | disabled |
| Button press (global) | scale 0.97 | CSS `:active` 90 ms | none |
| Theme switch | clip-path circle from toggle via `startViewTransition` | 450 ms `--ease-ink` | instant swap |
| Wordmark star | rotate 0→45° on hover | `snappy` | none |
| Numbers (all) | `RollingNumber` | existing | existing fade |

## 5. What retires
- `BorderBeam` on the exam hero (orbiting light reads as template; violates "no ambient loop"). Keep the component file only if another surface still uses it; otherwise delete it and its `docs/MOTION.md` entry moves to Rejected.
- The timeline's infinite "breathing" glow on the current class: replaced by the elapsed fill, which carries information.
- The amber radial wash stays (it is the "temperature" idea) but re-tuned to the parchment palette and capped at 10% strength.

## 6. Performance rules
- Zero infinite animations on Today when idle. Verify: `document.getAnimations().filter(a => a.effect.getTiming().iterations === Infinity).length === 0` after the entrance.
- The clock-driven updates (Now bookmark, sun, elapsed fill) piggyback on the existing 10 s app clock; no new timers.
- Linked highlighting must not re-render React components: one attribute on the root + CSS.
- Measure on the MacBook Air M5: entrance ≤ 1 dropped frame at 60 Hz (Performance panel), hovering across the Register at speed keeps frames < 16.7 ms, layout shift (CLS) on load < 0.01.
- SVG: Dial ≤ 60 elements; contour textures rendered once per subject id and memoised (deterministic from the id), ≤ 30 paths each.
