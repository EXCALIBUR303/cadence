/**
 * The four landing concepts (docs/v3/ARCHITECTURE.md §5), and the one Sid chose to build from
 * them: the Desk that hands over to the Gate (docs/v3/LANDING-DESK-GATE.md, `candidate`), which is
 * the landing at /welcome since 2026-11-28 (and also here, at /welcome/desk-gate, for the gallery).
 */
export const CONCEPTS = [
  { id: "gate", name: "The Campus Gate", tagline: "Your semester, in flow.", route: "/welcome/gate", task: "Task 7", candidate: false },
  { id: "orbit", name: "The Orbit", tagline: "Plan · Study · Track · Grow", route: "/welcome/orbit", task: "Task 6", candidate: false },
  { id: "blueprint", name: "The Blueprint", tagline: "Build your academic flow.", route: "/welcome/blueprint", task: "Task 4", candidate: false },
  { id: "desk", name: "The Desk", tagline: "A focused semester.", route: "/welcome/desk", task: "Task 5", candidate: false },
  { id: "desk-gate", name: "The Desk → Gate", tagline: "A focused semester.", route: "/welcome/desk-gate", task: "Landing", candidate: true },
] as const;

export type ConceptId = (typeof CONCEPTS)[number]["id"];

export const conceptById = (id: ConceptId) => CONCEPTS.find((c) => c.id === id)!;
