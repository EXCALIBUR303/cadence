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

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // UI: no direct database access (BLUEPRINT handoff) and no direct Motion+ (docs/MOTION.md rule 1).
  {
    files: ["app/**/*.{ts,tsx}", "components/**/*.{ts,tsx}"],
    ignores: ["components/motion/**"],
    rules: {
      "no-restricted-imports": ["error", { paths: [noDexie], patterns: [noSchema, noMotionPlus] }],
    },
  },
  // components/motion/ is the one place Motion+ may be imported; still no database.
  {
    files: ["components/motion/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": ["error", { paths: [noDexie], patterns: [noSchema] }],
    },
  },
  // lib/ owns the database (repositories) but must not pull Motion+ into logic.
  {
    files: ["lib/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": ["error", { patterns: [noMotionPlus] }],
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
  ]),
]);

export default eslintConfig;
