import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

// Import boundaries. ESLint replaces (does not merge) rule options between
// blocks, so each block lists every restriction that applies to its files.
const noDexie = { name: "dexie", message: "Use @/lib/repositories instead of Dexie directly." };
const noSchema = {
  group: ["@/lib/db/schema", "@/lib/db/schema.*", "**/db/schema"],
  message: "The database is internal. Use @/lib/repositories.",
};
const noMotionPlus = {
  group: ["motion-plus", "motion-plus/*"],
  message: "Import Motion+ through components/motion/ (see docs/MOTION.md).",
};

// V3 engine ownership (docs/v3/ARCHITECTURE.md §2.1): one engine per job, enforced by where each may be imported.
const noGsap = {
  group: ["gsap", "gsap/*", "@gsap/*"],
  message: "GSAP is for the landing pages only (components/landing/). Use Motion elsewhere.",
};
const noThree = {
  group: ["three", "three/*", "@react-three/*"],
  message: "Three.js is for the Campus Gate only (components/landing/gate/).",
};
const noRecharts = {
  group: ["recharts", "recharts/*"],
  message: "Recharts is for charts only (components/charts/).",
};

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // UI: no direct database access (BLUEPRINT handoff) and no direct Motion+ (docs/MOTION.md rule 1).
  {
    files: ["app/**/*.{ts,tsx}", "components/**/*.{ts,tsx}"],
    ignores: ["components/motion/**"],
    rules: {
      "no-restricted-imports": ["error", { paths: [noDexie], patterns: [noSchema, noMotionPlus, noGsap, noThree, noRecharts] }],
    },
  },
  // components/motion/ is the one place Motion+ may be imported; still no database.
  {
    files: ["components/motion/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": ["error", { paths: [noDexie], patterns: [noSchema, noGsap, noThree, noRecharts] }],
    },
  },
  // Each engine's own area. These come after the blocks above, so they win for their files.
  {
    files: ["components/landing/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": ["error", { paths: [noDexie], patterns: [noSchema, noMotionPlus, noThree, noRecharts] }],
    },
  },
  {
    files: ["components/landing/gate/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": ["error", { paths: [noDexie], patterns: [noSchema, noMotionPlus, noRecharts] }],
    },
  },
  {
    files: ["components/charts/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": ["error", { paths: [noDexie], patterns: [noSchema, noMotionPlus, noGsap, noThree] }],
    },
  },
  // lib/ owns the database (repositories) but must not pull Motion+ into logic.
  {
    files: ["lib/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": ["error", { patterns: [noMotionPlus, noGsap, noThree, noRecharts] }],
    },
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // tesseract.js's worker and wasm cores, copied from node_modules (scripts/copy-ocr.mjs)
    "public/ocr/**",
    // the Vercel build output and pulled settings (scripts/deploy-vercel.sh)
    ".vercel/**",
  ]),
]);

export default eslintConfig;
