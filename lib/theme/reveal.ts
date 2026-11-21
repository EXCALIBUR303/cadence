/**
 * Swap the theme with a circle growing out of `origin` (View Transitions API, clip-path on the
 * new snapshot, 450 ms). No API, no origin, or reduced motion → instant. `apply` must write
 * `data-theme` synchronously (usePrefs does).
 */
export function revealTheme(apply: () => void, origin: Element | null, allowed: boolean) {
  const doc = document as Document & { startViewTransition?: (cb: () => void) => { ready: Promise<void>; finished: Promise<void> } };
  if (!allowed || !doc.startViewTransition || !origin || document.visibilityState !== "visible") return apply();

  const r = origin.getBoundingClientRect();
  const x = r.left + r.width / 2;
  const y = r.top + r.height / 2;
  const radius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
  const root = document.documentElement;
  root.dataset.themeSwap = ""; // CSS: no crossfade, no body colour transition, while it runs
  const t = doc.startViewTransition(apply);
  void t.ready
    .then(() =>
      root.animate(
        { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
        { duration: 450, easing: "cubic-bezier(0.16, 1, 0.3, 1)", pseudoElement: "::view-transition-new(root)" },
      ),
    )
    .catch(() => {});
  void t.finished.finally(() => delete root.dataset.themeSwap);
}

/** Where a sun-driven flip grows from: the dial's sun if Today shows one, else the header toggle. */
export function revealOrigin(): Element | null {
  return document.querySelector("[data-sun-origin]") ?? document.querySelector("[data-theme-toggle]");
}
