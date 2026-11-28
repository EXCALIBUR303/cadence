# The production landing: Desk → Gate

Opus 5.5, effort High. 2026-11-28. Status: **approved with the 3D gate. Steps 1–3 are built** (the square Desk; the gate drawn; the Orbit stones and the 3D gate) **and waiting for Sid's live review**. Steps 4 (polish, phone, dark) and 5 (swap into production) are not started. The log is in `PROGRESS.md`.

Built in step 1, with differences from the plan below:
- **Books:** they are not a control. Their spines name subjects but don't lift on hover, because a control that does nothing is noise. The four interactions are the lamp, the page, the sticky note and the pencil.
- **Doodle:** it sits in the top corner of the right page (bottom right on a phone).
- **Button label:** the button is the shared "Start your semester" / "Open your semester", not "Begin semester", so the wording matches every other landing.

Sid's brief, in his words, condensed: the Desk is the first screen, made properly, with every animation and every line straight, nothing crooked, and it is interactive. "Begin semester" shows a gate (any gate, not necessarily the campus one), then a second transition into the app. Orbit and Blueprint take part while the semester begins.

## The idea in one line

You sit down at your desk, plan the semester on paper, and walk through a gate into it.

The landing has three scenes and one engine per element. This document's `§` references are to `ARCHITECTURE.md`.

## Scene 1: the Desk (first screen)

**What changes from today's Desk (`/welcome/desk`):**
- **Nothing is tilted.**
  - The notebook, sticky note, pencil and books sit at 0°, and the desk is seen straight down.
  - Every object sits on the 8 px grid, the notebook is centred, the pencil runs parallel to the notebook's bottom edge, and the books stand square to the right edge.
  - The settle-in motion keeps a small rotation that ends at exactly 0°, so the motion has weight but the rest state is square.
- **The lamp is redrawn** with geometric strokes: straight arm segments, true circles at the joints, and a shade built from two straight lines and an arc. The mug ring becomes a complete circle.
- **Ink lines become measured.** The hand-wobbly underlines under the date and the exam become straight ruled lines, drawn left to right with a pen, like a ruler stroke.
- **The blur "focus pull" goes.** Animating `filter: blur` is one of the reasons the Desk scores B. A small fade of the back layers gives the same depth without the cost. The pencil and books lose their `drop-shadow` filters, and the shadow tokens are used instead.

**Interactive.** Every object is a real control with a label and a keyboard path. All of them are optional, and the page works without touching any of them.

| Object | Pointer / touch | Keyboard | What it shows |
|---|---|---|---|
| Lamp | click the switch | Enter | Light on and off: the warm light fades, and the theme does not change |
| Notebook | drag the page corner, or click it | ← / → | Turns between **Today** and **This week**: the visitor's real week, or a labelled sample |
| Sticky note | hover lifts its corner; click | Enter | Peels to show the next deadline (real, or labelled sample) |
| Pencil | drag | ← / → | Rolls along the desk and stays parallel |
| Books | hover | focus | Spines lift a few px; each spine names a real subject (or a sample one) |

- Pointer parallax stays (three depth layers, desktop only) but is halved, so nothing swims.
- Idle: after about 8 s with no input, a faint arch is sketched in the notebook's margin as a doodle. It is a hint of where "Begin semester" leads, and the page never moves on by itself.

## Scene 2: Begin semester (the transition, about 2.6 s)

One GSAP master timeline. Times are seconds after the click.

| Time | What | Taken from | Engine |
|---|---|---|---|
| 0–0.4 | Objects slide off the desk (books right, pencil down, sticky up); the notebook stays | Desk | GSAP |
| 0.2–0.9 | **Blueprint:** the notebook's page turns into drafting paper; the major grid draws across the screen, left to right, then top to bottom | Blueprint (`sheetIn` grid) | GSAP DrawSVG |
| 0.6–1.5 | Construction lines draw **the gate** in elevation: the Campus Gate's middle arch and piers, seen from exactly the 3D camera's starting viewpoint, with a compass sweep for the arch and dimension ticks. Ruled and compass lines only | Gate (shape) and Blueprint (style) | GSAP DrawSVG |
| 1.1–1.9 | **Orbit:** the four modules (Plan, Study, Track, Grow, with real numbers when the device has a semester) fly out of the arch's opening, circle it once, and settle as four stones around the arch | Orbit (modules, `useOrbitModules`) | GSAP |
| 1.8–2.4 | **The drawing becomes the 3D gate.** The 3D scene fades in under the drawing from the same viewpoint, the light rises and the haze thins, and the construction lines and stones fade out | Gate (`GateCanvas`, `onReady` sequence) | GSAP → R3F (reading a GSAP-owned object) |
| 2.4–3.8 | The camera dollies through the middle arch (z −8 → +2, FOV 42 → 54), and the frame fills with the page colour as it passes | Gate (Enter dolly) | GSAP |
| 3.8 | `EntryCurtain` takes the colour and hands over | existing | Motion+ |

**The gate is the 3D Campus Gate (Sid's choice, 2026-11-28).**
- **Load:** the 3D chunk (at most 220 KB gzip, §5.1) is fetched after Scene 1 has settled, when the browser is idle, so it never slows the Desk. If you click before it has loaded, the drawing waits for it, up to 1.5 s, and then goes on without it.
- **Fallback:** with no WebGL, low memory, a slow device or reduced motion, the 1.8–2.4 s part shows the engraved `GatePoster` instead, and the dolly becomes a scale-up through the arch on the poster. These are the same checks as the Campus Gate today (`gateCapability`).
- **Frame rate:** at least 50 fps on an M1 at 1440 × 900, and under 30 draw calls, as §5.1.
- **Total time:** Scene 2 grows to about 3.8 s. That's longer than the SVG version, because the dolly needs time to read as a walk through the gate.

## Scene 3: into the app

- **New device:** onboarding, as every "Start your semester" button does today.
- **Returning device:** Today. The button reads "Open your semester", and the transition is the same.
- **Today:** its own entrance plays after the curtain, unchanged.

## Everything else

- **Skip intro / Esc:** jumps Scene 1 to its finished state. A second press during Scene 2 jumps to the curtain.
- **Reduced motion:**
  - The finished, square desk with no parallax.
  - "Begin semester" shows the finished gate drawing for 400 ms (a crossfade), then goes in.
  - Nothing slides or rotates.
- **Phone:**
  - A top-down crop where the notebook fills the width.
  - The lamp and books are edge details.
  - Interactions are tap only (the page corner, the sticky note).
  - Scene 2 runs the same story in a vertical frame with three Orbit stones instead of four.
- **Dark theme:** night desk, cream lines on brown, the lamp lit, and the gate drawn as on the Blueprint's dark sheet.
- **Data:** every number is the visitor's own or labelled "sample", as now.
- **Below the hero:** the shared V2 feature sections, unchanged.

## Budgets

- **JavaScript:** under 60 KB on first load, including GSAP and its plugins (the Desk and Blueprint budget). The 3D chunk (at most 220 KB gzip) loads only after Scene 1 has settled.
- **MotionScore:** A or better, against Desk B and Blueprint C today. The known causes go: the blur animation, the filter drop-shadows, and the per-frame layout work in the Blueprint sheet (we reuse only its grid draw, which is stroke-dashoffset).
- **Performance:** LCP under 1.5 s locally, CLS 0, and no infinite animation once Scene 1 has settled. The idle doodle draws once.

## What I reuse and what stays

- **Reused:** `deskIn` (rewritten for the square layout), Blueprint's grid draw, `useOrbitModules` and `orbitModules`, `GatePoster`'s line art, `LandingFrame`, `EntryCurtain`, `useDestination`, and `useLandingTimeline`.
- **The four concepts stay** in `/dev/landings` as they are. The new landing is added there as a fifth entry (`/welcome/desk-gate`), so you can compare.
- **`RootGate` and `/welcome` do not change** until you say so after seeing it live. Removing the four old concepts is a separate question for later.

## Build plan (each step ends with e2e, screenshots and a MotionScore, and I stop for you after step 1 and after step 3)

1. **Square Desk:** the layout, lamp, ink and shadows, plus all five interactions and the idle doodle. You review it live.
2. **The gate drawing:** the Blueprint grid, the construction of the gate, hatch and fill.
3. **Orbit stones, doors and hand-off:** the full Scene 2 into the curtain. You review it live.
4. **Phone, reduced motion, dark, Skip:** e2e (`e2e/landing-desk-gate.spec.ts`) and the MotionScore audit.
5. **Swap into production:** on your word only.

Model: Opus 5.5 High for steps 1–3 (the craft). Step 4 can run on Sonnet 5.5 High if you prefer, and step 5 is small.

## Decisions

- **2026-11-28, Sid: "Use the 3D gate".** Scene 2 ends in the 3D Campus Gate (above).
- **The gate first appears only on "Begin semester"**, with the faint arch doodle as an idle hint. This is the recommendation, kept because Sid's answer did not ask for the timed hand-over.
- **Step 1 is approved to start.**
