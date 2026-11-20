# Cadence redesign — Dependency evaluation

Principle: every dependency needs a job nothing already installed can do. Cadence already has a capable stack; the redesign should mostly *use more of it*.

Current stack (unchanged): Next.js 16.4 (webpack, App Router, `cacheComponents`), React 19.3 (+ React Compiler lint), Tailwind v4, Motion 14 (`motion/react`), Motion+ 4.3 (`motion-plus` = `@motionplus/core`), Radix (dialog, dropdown-menu, switch, tooltip, slot; popper already pulled in), cmdk, dnd-kit, Dexie, Zustand, date-fns, Tiptap, pdf.js.

## Verdicts

### Add (2)
| Package | Why | Cost | Licence |
|---|---|---|---|
| `@fontsource-variable/newsreader` 5.3.0 | The editorial serif (display + text optical sizes in one variable family); self-hosted, offline-safe | Ship only the latin `wght` + `opsz` (and italic) woff2 through `next/font/local`: ~60–90 KB per style, cached | OFL-1.1 |
| `@radix-ui/react-popover` 1.3.1 | Timeline class popovers and unit-tick details need click-to-pin, focus trap-lite and correct placement; tooltips can't hold buttons | Small: `react-popper`, `dismissable-layer`, `focus-scope` are already installed via dropdown/tooltip | MIT |

### Use more of what we own
| Already installed | New use |
|---|---|
| **Motion+ `AnimateText`** | Greeting entrance (word stagger), "Revise next: …" label change. Replaces any need for GSAP SplitText. |
| **Motion+ `useMagneticPull`** | Exactly two primary CTAs: "Revise next" and "Resume". Pointer only; never on dense controls. |
| **Motion+ `AnimateNumber`** (`RollingNumber`) | Countdown, unit counts, filter counts, row percentages. Already wrapped without layout shift. |
| **Motion `layout`/`layoutId`/`AnimatePresence`** | Row expansion, list reflow, filter changes, nav pill, popover enter/exit. |
| **React `<ViewTransition>`** | Register row → Subject space morph (same name as the Subjects grid card), theme-switch reveal (`document.startViewTransition` + clip-path). |
| **Plain SVG** | Day Dial, Ribbon ticks, unit ticks, subject contour textures, check-mark draw (`pathLength`). |
| **CSS** | Hover colours, hairline transitions, grain, `:active` press, reduced-motion overrides. |

### Considered and rejected
| Option | Why not |
|---|---|
| **GSAP 3.15** (now free incl. SplitText/MorphSVG) | Would be a second animation engine doing Motion's job. SplitText duplicates Motion+ `AnimateText`/`splitText`; MorphSVG isn't needed (our icon morphs are two-path swaps). Mixing engines splits reduced-motion handling and timing tokens. Revisit only for a marketing site. |
| **Three.js / React Three Fiber** | No part of a study dashboard is better in 3D. Large bundle, GPU cost on battery, accessibility nil. The Day Dial does the "wow" job in SVG. |
| **Lottie / Rive** | Needs an asset pipeline and a designer authoring files; can't read our tokens or data. SVG + Motion covers our vignettes. |
| **Number Flow** (`@number-flow/react`) | Duplicates Motion+ `AnimateNumber`, which is licensed and already wrapped. |
| **Magic UI, Aceternity UI, React Bits, Motion Primitives** (as dependencies) | Copy-paste component sets with a recognisable "template" look (shine borders, spotlight cards, meteors) — exactly what the brief says to avoid. Licences are fine (MIT; React Bits MIT + Commons Clause allows app use), so individual *techniques* may be studied, but nothing gets pasted in unrestyled. |
| **shadcn/ui** | We already own the equivalent (Radix + our tokens + `form-ui`). Adopting it means re-skinning every control for no new capability. |
| **React Aria** | Excellent, but a second accessibility primitive system next to Radix. Keep one. |
| **lucide-react / Phosphor** | Cadence has its own glyph set (`components/glyphs.tsx`, `components/shell/icons.tsx`). Add the three nav icons and sun/moon by hand in the same stroke style; a generic icon set would dilute the identity. |
| **CSS scroll-driven animations** | Now in all engines (Firefox shipped Oct 2026), but the dashboard is short and has nothing that should be scrubbed by scroll. Allowed later as progressive enhancement (e.g. a compact sticky masthead), not in this round. |
| **Motion+ `Cursor`, `Carousel`, `Ticker`, `ScrambleText`, `Typewriter`, curtains, gallery** | Already rejected in `docs/MOTION.md` for tone and precision; nothing in the brief changes that. |
| **Motion+ `AnimateView`** | React's native `<ViewTransition>` already does our shared-element morphs on Next 16. One system. |
| **Motion+ `AnimateSuspense` / `AnimateActivity`** | Promising (skeleton → content, Next 16's hidden routes), but Today renders from a cached live query, not Suspense. Note for a later loading-state pass; not needed now. |
| **Vue** | Different framework; no technical reason to introduce it into a React app. |

## Bundle and performance budget
- Net new JS for the dashboard: ≤ 15 KB gzipped (Popover + new components). Motion+ entries are already in the bundle.
- Fonts: replace Instrument Serif (2 files) with Newsreader (2 variable files). Net roughly neutral.
- No new runtime loops. Zero `repeat: Infinity` on Today when idle (the timeline glow and Border Beam loops retire).
