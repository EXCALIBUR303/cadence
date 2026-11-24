import { Arch } from "@/components/art/arch";
import { Colonnade } from "@/components/art/colonnade";

/**
 * The Gate's poster: a layered SVG engraving of the same view the 3D scene shows (three arches
 * receding along a path, a roofline on the horizon, low sun from the left, the moon at dusk).
 * It is the first thing painted, so the page is complete before any 3D code arrives, and it is
 * what stays for reduced motion, a device without WebGL, a slow device or low memory. Hairline
 * strokes in `--stone`; fills are the page's own tokens, so light and dark both work.
 */
export function GatePoster({ className = "" }: { className?: string }) {
  return (
    <svg data-gate-poster viewBox="0 0 1200 675" preserveAspectRatio="xMidYMax slice" aria-hidden focusable="false" className={`gate-poster text-stone ${className}`}>
      <defs>
        <radialGradient id="gate-halo" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="var(--sunlight)" stopOpacity="0.55" />
          <stop offset="100%" stopColor="var(--sunlight)" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="gate-ground" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="var(--surface-2)" />
          <stop offset="100%" stopColor="var(--surface-1)" />
        </linearGradient>
      </defs>

      {/* the low afternoon sun from the left (the moon, at dusk) */}
      <circle cx={170} cy={330} r={230} fill="url(#gate-halo)" className="gate-sun" />
      <circle cx={170} cy={330} r={34} fill="var(--sunlight)" opacity={0.85} className="gate-sun" />
      <circle cx={1010} cy={170} r={22} fill="var(--stone)" opacity={0.7} className="gate-moon" />

      {/* the roofline on the horizon */}
      <path d="M0 428V398h46l14-26 14 26h52V384h38v-18l22-16 22 16v18h42v30h46l12-22 12 22h60v-26h34l18-20 18 20h30v26h210v-30h40l16-22 16 22h40v-16h32v-22l20-14 20 14v22h40l12-18 12 18h58v34h120v-24l16-16 16 16v24H1200v28z" fill="var(--surface-2)" stroke="currentColor" strokeWidth={1} opacity={0.75} />

      {/* the ground and the path leading in */}
      <path d="M0 428H1200V675H0z" fill="url(#gate-ground)" />
      <path d="M560 428L250 675M640 428L950 675M572 428L440 675M628 428L760 675M586 428L585 675M614 428L615 675" stroke="currentColor" strokeWidth={0.8} opacity={0.55} />
      <path d="M0 450H1200M0 480H1200M0 530H1200M0 610H1200" stroke="currentColor" strokeWidth={0.5} opacity={0.25} />

      {/* colonnades at the sides */}
      <Colonnade x={20} y={330} width={260} height={216} className="opacity-60" />
      <Colonnade x={920} y={330} width={260} height={216} className="opacity-60" />

      {/* three arches along the path, each inside the opening of the one before */}
      <Arch x={420} y={64} width={360} height={450} />
      <Arch x={512} y={254} width={175} height={219} />
      <Arch x={557} y={324} width={85} height={106} />
    </svg>
  );
}
