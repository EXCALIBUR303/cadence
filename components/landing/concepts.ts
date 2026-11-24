/** The four landing concepts (docs/v3/ARCHITECTURE.md §5). The V2 page at /welcome stays production until Sid chooses one. */
export const CONCEPTS = [
  { id: "gate", name: "The Campus Gate", tagline: "Your semester, in flow.", route: "/welcome/gate", task: "Task 7" },
  { id: "orbit", name: "The Orbit", tagline: "Plan · Study · Track · Grow", route: "/welcome/orbit", task: "Task 6" },
  { id: "blueprint", name: "The Blueprint", tagline: "Build your academic flow.", route: "/welcome/blueprint", task: "Task 4" },
  { id: "desk", name: "The Desk", tagline: "A focused semester.", route: "/welcome/desk", task: "Task 5" },
] as const;

export type ConceptId = (typeof CONCEPTS)[number]["id"];

export const conceptById = (id: ConceptId) => CONCEPTS.find((c) => c.id === id)!;
