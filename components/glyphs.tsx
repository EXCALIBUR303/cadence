"use client";

import { motion } from "motion/react";
import type { SVGProps } from "react";
import type { FieldId } from "@/lib/db/types";
import { useMotionAllowed } from "@/lib/use-motion-allowed";

/* ---------------------------------------------------------------- subjects */

/** Stroke paths (24×24) for every glyph id the seed catalog uses. Unknown ids fall back to "book". */
const SUBJECT_PATHS: Record<string, string[]> = {
  book: ["M4.5 5.5A1.5 1.5 0 0 1 6 4h13.5v15H6a1.5 1.5 0 0 0-1.5 1.5z", "M4.5 20.5v-15", "M8.5 8.5h7"],
  calculator: ["M7 3h10a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z", "M8.5 6.5h7v3h-7z", "M8.5 14h.01M12 14h.01M15.5 14h.01M8.5 17.5h.01M12 17.5h.01M15.5 17.5h.01"],
  atom: ["M12 12h.01", "M3 12c0-2 4-3.6 9-3.6s9 1.6 9 3.6-4 3.6-9 3.6S3 14 3 12z", "M7.5 4.2c1.7-1 5.1 1.7 7.6 6s3 8.6 1.4 9.6-5.1-1.7-7.6-6-3-8.6-1.4-9.6z", "M16.5 4.2c1.7 1 1.1 5.3-1.4 9.6s-5.9 7-7.6 6-1.1-5.3 1.4-9.6 5.9-7 7.6-6z"],
  flask: ["M9 3h6", "M10 3v6.5L5 19a1.5 1.5 0 0 0 1.3 2h11.4a1.5 1.5 0 0 0 1.3-2L14 9.5V3", "M7.5 15h9"],
  code: ["m8 8-4 4 4 4", "m16 8 4 4-4 4", "m13.5 5.5-3 13"],
  circuit: ["M3 12h4l2-4.5 4 9 2-4.5h6", "M3 12h.01M21 12h.01"],
  compass: ["M12 3.5a1.6 1.6 0 1 1 0 3.2 1.6 1.6 0 0 1 0-3.2z", "M12 6.7 6 20.5", "M12 6.7l6 13.8", "M8 15.5h8"],
  leaf: ["M5 19c0-8 6-14 15-14 0 9-6 15-14 15", "M5 19l7.5-7.5"],
  network: ["M6 4a2 2 0 1 1 0 4 2 2 0 0 1 0-4zM18 4a2 2 0 1 1 0 4 2 2 0 0 1 0-4zM12 16a2 2 0 1 1 0 4 2 2 0 0 1 0-4z", "M7.5 7.5l3.5 8.5M16.5 7.5 13 16M8 6h8"],
  cpu: ["M8.5 7h7A1.5 1.5 0 0 1 17 8.5v7a1.5 1.5 0 0 1-1.5 1.5h-7A1.5 1.5 0 0 1 7 15.5v-7A1.5 1.5 0 0 1 8.5 7z", "M10 3v4M14 3v4M10 17v4M14 17v4M3 10h4M3 14h4M17 10h4M17 14h4"],
  chart: ["M4 20h16", "M7 16v-5M12 16V7M17 16V9"],
  database: ["M5 6c0-1.4 3.1-2.5 7-2.5S19 4.6 19 6s-3.1 2.5-7 2.5S5 7.4 5 6z", "M5 6v12c0 1.4 3.1 2.5 7 2.5s7-1.1 7-2.5V6", "M5 12c0 1.4 3.1 2.5 7 2.5s7-1.1 7-2.5"],
  gear: ["M12 9a3 3 0 1 1 0 6 3 3 0 0 1 0-6z", "M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1"],
  brain: ["M12 5a3 3 0 0 0-5.5 1.5A3 3 0 0 0 5 12a3 3 0 0 0 2 5 3 3 0 0 0 5 1.5z", "M12 5a3 3 0 0 1 5.5 1.5A3 3 0 0 1 19 12a3 3 0 0 1-2 5 3 3 0 0 1-5 1.5"],
  layers: ["M12 3 3 8l9 5 9-5z", "M3 12.5l9 5 9-5", "M3 16.5l9 5 9-5"],
  globe: ["M12 3a9 9 0 1 1 0 18 9 9 0 0 1 0-18z", "M12 3c2.5 2.5 3.8 5.5 3.8 9s-1.3 6.5-3.8 9c-2.5-2.5-3.8-5.5-3.8-9S9.5 5.5 12 3z", "M3 12h18"],
  scale: ["M12 4v16M8 20h8M5 7h14", "M5 7l-2.5 6a2.5 2.5 0 0 0 5 0z", "M19 7l-2.5 6a2.5 2.5 0 0 0 5 0z"],
  wrench: ["M14.7 6.3a4 4 0 0 0 5 5l-9.4 9.4a2.1 2.1 0 0 1-3-3l9.4-9.4a4 4 0 0 0-2-2z"],
  building: ["M6 3h12a1 1 0 0 1 1 1v17H5V4a1 1 0 0 1 1-1z", "M9 7h.01M15 7h.01M9 11h.01M15 11h.01M9 15h.01M15 15h.01", "M10.5 21v-3h3v3"],
  camera: ["M5 7h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2z", "M8 7l1.5-3h5L16 7", "M12 10a3.5 3.5 0 1 1 0 7 3.5 3.5 0 0 1 0-7z"],
  palette: ["M12 3a9 9 0 1 0 0 18c1.1 0 1.5-.8 1.5-1.5 0-1.5-1-1.6-1-2.8 0-.9.7-1.7 1.7-1.7H16a5 5 0 0 0 5-5c0-3.9-4-7-9-7z", "M7.5 11h.01M10 7.5h.01M14 7.5h.01M16.5 11h.01"],
  pen: ["M15 4l5 5L9 20H4v-5z", "M13 6l5 5"],
  cube: ["M12 3 4 7.5v9L12 21l8-4.5v-9z", "M4 7.5l8 4.5 8-4.5", "M12 12v9"],
  type: ["M5 7V4h14v3", "M12 4v16", "M9 20h6"],
};

export const SUBJECT_GLYPHS = Object.keys(SUBJECT_PATHS);

export function SubjectGlyph({ id, ...props }: { id: string } & SVGProps<SVGSVGElement>) {
  const paths = SUBJECT_PATHS[id] ?? SUBJECT_PATHS.book;
  return (
    <svg
      width={18}
      height={18}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.7}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      {...props}
    >
      {paths.map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  );
}

/* ------------------------------------------------------------------- fields */

/**
 * Large field glyphs for onboarding tiles. Each has one small "signature" motion
 * that plays only while the tile is hovered/focused/selected (`active`), never as an
 * ambient loop, and is static under reduced motion.
 */
export function FieldGlyph({ field, active, size = 44 }: { field: FieldId; active: boolean; size?: number }) {
  const allowed = useMotionAllowed();
  const on = active && allowed;
  const svg = {
    width: size,
    height: size,
    viewBox: "0 0 48 48",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 2,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true,
  };
  const draw = (delay = 0) => ({
    initial: false as const,
    animate: { pathLength: on ? [0, 1] : 1 },
    transition: on ? { duration: 0.9, delay, ease: [0.16, 1, 0.3, 1] as const } : { duration: 0 },
  });

  switch (field) {
    case "engineering":
      return (
        <svg {...svg}>
          <motion.g
            style={{ originX: "24px", originY: "24px" }}
            animate={{ rotate: on ? 60 : 0 }}
            transition={{ type: "spring", stiffness: 60, damping: 14 }}
          >
            <circle cx="24" cy="24" r="6" />
            <path d="M24 6v6M24 36v6M6 24h6M36 24h6M11.3 11.3l4.2 4.2M32.5 32.5l4.2 4.2M11.3 36.7l4.2-4.2M32.5 15.5l4.2-4.2" />
            <circle cx="24" cy="24" r="13" strokeOpacity={0.35} />
          </motion.g>
        </svg>
      );
    case "architecture":
      return (
        <svg {...svg}>
          <circle cx="24" cy="9" r="3" />
          <path d="M24 12 13 40M24 12l11 28" />
          <motion.path d="M10 30c7 5 21 5 28 0" {...draw(0.1)} />
        </svg>
      );
    case "design":
      return (
        <svg {...svg}>
          <path d="M30 8l10 10-18 18H12V26z" />
          <path d="M26 12l10 10" />
          <motion.path d="M8 42c6-4 12 2 18-2s10-2 14 0" strokeOpacity={0.7} {...draw()} />
        </svg>
      );
    case "sciences":
      return (
        <svg {...svg}>
          <circle cx="24" cy="24" r="2.5" fill="currentColor" />
          <motion.g style={{ originX: "24px", originY: "24px" }} animate={{ rotate: on ? 180 : 0 }} transition={{ duration: on ? 1.6 : 0.4, ease: [0.16, 1, 0.3, 1] }}>
            <ellipse cx="24" cy="24" rx="18" ry="7" />
            <ellipse cx="24" cy="24" rx="18" ry="7" transform="rotate(60 24 24)" />
            <ellipse cx="24" cy="24" rx="18" ry="7" transform="rotate(120 24 24)" />
          </motion.g>
        </svg>
      );
    case "commerce":
      return (
        <svg {...svg}>
          <path d="M6 41h36" />
          {[
            [12, 22],
            [21, 14],
            [30, 18],
            [39, 8],
          ].map(([x, top], i) => (
            <motion.path
              key={x}
              d={`M${x} 37V${top}`}
              strokeWidth={5}
              style={{ originY: "37px" }}
              initial={false}
              animate={{ scaleY: on ? [0.2, 1] : 1 }}
              transition={on ? { type: "spring", stiffness: 260, damping: 18, delay: i * 0.06 } : { duration: 0 }}
            />
          ))}
        </svg>
      );
    case "medicine":
      return (
        <svg {...svg}>
          <motion.path d="M4 26h9l4-9 6 18 5-14 3 5h13" {...draw()} />
        </svg>
      );
    case "law":
      return (
        <svg {...svg}>
          <path d="M24 8v32M16 40h16" />
          <motion.g style={{ originX: "24px", originY: "12px" }} animate={{ rotate: on ? [0, -8, 5, 0] : 0 }} transition={{ duration: 1.1 }}>
            <path d="M9 12h30" />
            <path d="M9 12 4 24a5 5 0 0 0 10 0z" />
            <path d="M39 12l-5 12a5 5 0 0 0 10 0z" />
          </motion.g>
        </svg>
      );
    case "arts":
      return (
        <svg {...svg}>
          <path d="M8 10h12a4 4 0 0 1 4 4v26a3 3 0 0 0-3-3H8zM40 10H28a4 4 0 0 0-4 4v26a3 3 0 0 1 3-3h13z" />
          <motion.path d="M12 18h7M12 24h7M29 18h7M29 24h7" strokeOpacity={0.6} {...draw()} />
        </svg>
      );
    default:
      return (
        <svg {...svg}>
          <motion.path
            d="M24 6l3.5 11L38 20l-10.5 3.5L24 34l-3.5-10.5L10 20l10.5-3z"
            style={{ originX: "24px", originY: "20px" }}
            animate={{ scale: on ? [1, 1.15, 1] : 1, rotate: on ? 15 : 0 }}
            transition={{ duration: 0.8 }}
          />
          <path d="M37 33l1.5 4 4 1.5-4 1.5L37 44l-1.5-4-4-1.5 4-1.5z" strokeOpacity={0.6} />
        </svg>
      );
  }
}
