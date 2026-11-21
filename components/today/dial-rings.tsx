/**
 * Two very faint rings behind the hero dial, centred on it (PLAN_V2_MOTION §6): circles that
 * echo the dial and set it into the desk. Static: no animation of any kind (Today has no loops).
 * Sized from the dial, so they scale with it; the shell's <main> clips them at the window edge.
 * Behind Today's content (z -10 inside the isolated Today root, so above the dotted desk), and
 * cards are opaque, so text never sits on more than a hairline.
 */
export function DialRings() {
  return (
    <svg
      aria-hidden
      data-dial-rings
      viewBox="0 0 200 200"
      fill="none"
      className="pointer-events-none absolute left-1/2 top-1/2 -z-10 aspect-square w-[190%] max-w-none -translate-x-1/2 -translate-y-1/2"
    >
      {/* r 66 → 1.25× the dial's width; r 98 → 1.85× */}
      <circle cx="100" cy="100" r="66" stroke="var(--ring)" strokeWidth="1" vectorEffect="non-scaling-stroke" />
      <circle cx="100" cy="100" r="98" stroke="var(--ring)" strokeWidth="1" vectorEffect="non-scaling-stroke" opacity="0.7" />
    </svg>
  );
}
