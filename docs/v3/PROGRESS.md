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


## T2a: the shell (Sonnet 5.5, High). Done 2026-11-23

**Built**
- `components/shell/sidebar.tsx`: always-dark sidebar (`data-theme="dark"` subtree), 232 px from `xl` (1280), 72 px icon rail from `md` (768). Wordmark, Today, Subjects, Study, Schedule with a sliding active pill and `aria-current`; profile block (initial, name, "Semester N") and the Settings gear. It slides out and goes `inert` when the shell is hidden (Study, onboarding before its reveal) but keeps its width, so nothing shifts when it returns.
- `components/shell/wordmark.tsx`: "Cadence." with a terracotta full stop (A6), replacing the star.
- `lib/study/use-study-link.ts`: Study goes to the PDF last read (title in the tooltip), or `/subjects` with "Open a PDF to start studying".
- `app-shell.tsx`: sidebar + content column; the header is now the top bar (Pulse, search, theme, Quick add; the wordmark only on phones). Phones: bottom bar of Today, Subjects, Schedule and **More**, a menu that opens upwards with Study and Search on top, then appearance, back up, shortcuts. The Settings gear lives in the sidebar profile block.
- `N` opens the Quick add menu (never while typing, never with a dialog open); listed in the shortcuts sheet. `useShell.quickAddMenuOpen` drives it.
- `globals.css`: `shell-sidebar` joins `shell-header` / `shell-dock` as fixed frame during route changes; the chosen accent now reaches inside a dark subtree (it used to reset to iris there).
- Calendar, Analytics and Pulse items are **not** rendered yet (A8).

**Deviations**
1. The phone's More is a dropdown menu above the bar, not a bottom sheet, so every existing menu test and behaviour holds. A sheet can replace it in T12 when it gains the bell and Pulse.
2. The phone's Quick add `+` stays in the top bar (the plan listed it in More); the existing test and muscle memory depend on it.
3. Study is never marked active in the sidebar: Study Mode hides the shell, so it would never be seen.

**Tests changed (the old place of things)**: the phone-header test (More moved to the bottom bar); the Tab-order test now excludes the sidebar and top bar from "reading order after the header"; every `a[href^="/subjects/"]` selector is scoped to `main` (the sidebar's Study link also starts with `/subjects/`). New: `e2e/shell.spec.ts` (10 tests: dark sidebar in both themes at 232 px, links and `aria-current`, wordmark stop, Study resume and fallback, 72 px rail, phone bar and no sideways scroll, `N` including "not while typing", the sheet row, the gear menu, accent inside the sidebar).

**Checks**: typecheck, lint, 377 unit tests, contrast, OCR bundle, fresh production build; e2e shell 10/10, a11y, perf-a11y, motion, onboarding, welcome, theme, schedule all pass; today 19/19 (one earlier run had one failure in the Ledger test, which passed on three reruns and does not touch the shell: treat it as a flake to watch). Screenshots: `shell-desktop-light.png`, `shell-desktop-dark.png`, `shell-rail-light.png`, `shell-phone-light.png`.

**Not done / known**: the top bar has no date stepper or bell yet (T9, T12); nothing on the screens other than the shell uses the new primitives yet (T2b).
