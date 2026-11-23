# Cadence V3: progress log

## T1: tokens and primitives (Sonnet 5.5, High). Done 2026-11-23

**Added**
- `app/globals.css`: `--surface-0`, `--surface-4`, `--stone`, `--stone-faint`, `--sunlight`, `--remaining`, `--hatch`, `--shadow-l0`, `--shadow-l1`, `--dur-hover`; the `.type-*` roles; `.surface-l0/2/3/4`; `.card-lift` and `.card-actions`; `.btn-loading`. Tailwind bridge: `surface-0`, `surface-4`, `stone`, `stone-faint`, `sunlight`, `shadow-elev-0/1`.
- `lib/motion.ts`: `stage`, `cinematic`, `gsapEase`, `chart`, `orbit`; `interaction.pressScale` 0.97 → 0.98, `hoverMs`.
- `components/ds/`: `surface`, `card`, `section`, `stat`, `progress-rule`, `button` (+ `ButtonLink`), `icon-button`, `chip`, `kbd`, `empty-state`, `skeleton`; `segmented` and `hold-to-confirm` moved here (old paths re-export until T2).
- `lib/cx.ts`; `components/dev/ds-showcase.tsx` mounted at the end of `/dev/tokens`.
- ESLint: GSAP only in `components/landing/**`, Three only in `components/landing/gate/**`, Recharts only in `components/charts/**` (proved with probe files, then removed).
- Removed the direct `@radix-ui/react-slot` dependency (Radix packages still pull it in as their own dependency).

**Deviations from ARCHITECTURE.md (and why)**
1. `--surface-0` and `--surface-4` are derived from the sun-driven tokens with CSS relative colours (`oklch(from var(--bg) calc(l - 0.025) c h)`), not fixed values. Fixed values would not follow the Auto palette, and `skyCore` (inlined in the pre-paint script) would have had to change. `lib/theme/contrast-pairs.ts` derives them the same way (`withDerived`), so the year-long Auto sweep tests them too.
2. Dark `--surface-4` is `var(--surface-3)`, not a lighter 0.31. Anything lighter drops the faint caption text under AA in the dusk palette (4.4:1). In dark, level 4 is told apart by its shadow and border. Light `--surface-4` is whiter than paper, as specified.
3. `--done` is not a token: a variable declared at `:root` would be fixed there and could not pick up a subject's `--tint`. Components use `var(--tint, var(--accent))`.
4. `--shadow-l2` got the spec's +1 px x offset (both themes), a visible-only-in-detail change to every existing level-2 shadow.
5. Component props: `Surface` and `Card` take an `as` limited to block tags, rather than a fully generic polymorphic type (TypeScript could not infer it).

**Checks**: typecheck, lint, `check-contrast` ("All pairs pass", now including surface-0, surface-4 and stone), `check-ocr-bundle`, production build; 377 unit tests (+8); `e2e/design-system.spec.ts` 10/10; existing e2e files that touch the moved components or tokens (today, schedule, onboarding, a11y, motion, theme, palettes, perf-a11y) all pass. Screenshots: `shots-t1-light.png`, `shots-t1-dark.png`.

**Not done / known**: nothing uses the new primitives yet (that is T2); a hovered `Card` cannot be tested for the keyboard-only lift because the lift is deliberately pointer-only.
