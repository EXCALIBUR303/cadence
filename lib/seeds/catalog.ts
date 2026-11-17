import type { AccentKey, FieldId, SubjectColor } from "@/lib/db/types";

/**
 * Onboarding seed catalog — blueprint §B1.
 * Field -> Discipline -> Year -> typical subjects. Branch selection must *change
 * something concrete*: the pre-ticked subject list, the vocabulary, the accent.
 *
 * Scope per blueprint §H: Engineering (CSE, ECE, Mech, Civil), Architecture and
 * Design are curated; every other field/discipline/year falls back to a broad
 * generic set the student renames.
 */

export interface SeedSubject {
  name: string;
  /** glyph id; the UI maps it to an icon */
  glyph: string;
}

export interface Vocabulary {
  /** plural noun for hands-on sessions */
  practical: string;
  /** plural noun for assessments */
  assessment: string;
  /** plural noun for coursework */
  assignment: string;
}

export interface SeedDiscipline {
  id: string;
  label: string;
  /** year (1-based) -> subjects; years not listed fall back to the field's common/generic set */
  years: Record<number, SeedSubject[]>;
}

export interface SeedField {
  id: FieldId;
  label: string;
  blurb: string;
  accent: AccentKey;
  vocabulary: Vocabulary;
  /** optional degree chips */
  degrees: string[];
  /** typical programme length in years */
  years: number;
  disciplines: SeedDiscipline[];
  /** subjects shared by every discipline in a given year (e.g. engineering first year) */
  common: Record<number, SeedSubject[]>;
}

const s = (name: string, glyph: string): SeedSubject => ({ name, glyph });

/** Broad fallback: the student names these themselves. */
export const GENERIC_SUBJECTS: SeedSubject[] = [
  s("Core Subject 1", "book"),
  s("Core Subject 2", "book"),
  s("Core Subject 3", "book"),
  s("Core Subject 4", "book"),
  s("Practical / Lab", "flask"),
  s("Elective", "layers"),
];

const engineeringYear1: SeedSubject[] = [
  s("Engineering Mathematics I", "calculator"),
  s("Engineering Physics", "atom"),
  s("Engineering Chemistry", "flask"),
  s("Programming for Problem Solving", "code"),
  s("Basic Electrical Engineering", "circuit"),
  s("Engineering Graphics", "compass"),
  s("Communication Skills", "book"),
  s("Environmental Science", "leaf"),
];

const designFoundation: SeedSubject[] = [
  s("Design Fundamentals", "palette"),
  s("Drawing & Visualisation", "pen"),
  s("Design History & Culture", "book"),
  s("Materials & Making", "cube"),
  s("Colour & Form", "palette"),
  s("Digital Tools Basics", "layers"),
  s("Communication Skills", "type"),
];

const FIELDS: SeedField[] = [
  {
    id: "engineering",
    label: "Engineering",
    blurb: "Circuits, code, machines and structures",
    accent: "iris",
    vocabulary: { practical: "Labs", assessment: "Exams", assignment: "Assignments" },
    degrees: ["B.Tech", "B.E.", "M.Tech"],
    years: 4,
    common: { 1: engineeringYear1 },
    disciplines: [
      {
        id: "cse",
        label: "Computer Science",
        years: {
          2: [
            s("Data Structures", "network"),
            s("Discrete Mathematics", "calculator"),
            s("Digital Logic & Computer Organization", "cpu"),
            s("Object-Oriented Programming", "code"),
            s("Probability & Statistics", "chart"),
            s("Database Management Systems", "database"),
            s("Operating Systems", "gear"),
          ],
          3: [
            s("Design & Analysis of Algorithms", "network"),
            s("Computer Networks", "network"),
            s("Theory of Computation", "brain"),
            s("Software Engineering", "layers"),
            s("Compiler Design", "code"),
            s("Machine Learning", "brain"),
            s("Web Technologies", "globe"),
          ],
          4: [
            s("Distributed Systems", "network"),
            s("Cloud Computing", "globe"),
            s("Information Security", "scale"),
            s("Deep Learning", "brain"),
            s("Project Work", "layers"),
            s("Elective", "book"),
          ],
        },
      },
      {
        id: "ece",
        label: "Electronics & Communication",
        years: {
          2: [
            s("Network Analysis", "circuit"),
            s("Electronic Devices & Circuits", "circuit"),
            s("Signals & Systems", "chart"),
            s("Digital Electronics", "cpu"),
            s("Electromagnetic Theory", "atom"),
            s("Probability & Random Processes", "calculator"),
          ],
          3: [
            s("Analog Circuits", "circuit"),
            s("Digital Signal Processing", "chart"),
            s("Communication Systems", "network"),
            s("Microprocessors & Microcontrollers", "cpu"),
            s("Control Systems", "gear"),
            s("VLSI Design", "cpu"),
            s("Antennas & Propagation", "globe"),
          ],
          4: [
            s("Wireless Communication", "network"),
            s("Embedded Systems", "cpu"),
            s("Optical Communication", "atom"),
            s("Digital Image Processing", "camera"),
            s("Project Work", "layers"),
          ],
        },
      },
      {
        id: "mechanical",
        label: "Mechanical",
        years: {
          2: [
            s("Engineering Thermodynamics", "gear"),
            s("Fluid Mechanics", "flask"),
            s("Strength of Materials", "wrench"),
            s("Kinematics of Machinery", "gear"),
            s("Manufacturing Processes", "wrench"),
            s("Material Science", "atom"),
            s("Engineering Mathematics III", "calculator"),
          ],
          3: [
            s("Heat & Mass Transfer", "flask"),
            s("Dynamics of Machinery", "gear"),
            s("Machine Design", "compass"),
            s("Manufacturing Technology", "wrench"),
            s("Internal Combustion Engines", "gear"),
            s("Metrology & Measurements", "compass"),
            s("Industrial Engineering", "chart"),
          ],
          4: [
            s("CAD / CAM", "cube"),
            s("Refrigeration & Air Conditioning", "flask"),
            s("Mechatronics", "circuit"),
            s("Finite Element Analysis", "cube"),
            s("Project Work", "layers"),
          ],
        },
      },
      {
        id: "civil",
        label: "Civil",
        years: {
          2: [
            s("Surveying", "compass"),
            s("Strength of Materials", "wrench"),
            s("Fluid Mechanics", "flask"),
            s("Building Materials & Construction", "building"),
            s("Engineering Geology", "leaf"),
            s("Structural Analysis I", "building"),
          ],
          3: [
            s("Structural Analysis II", "building"),
            s("Design of RC Structures", "building"),
            s("Geotechnical Engineering", "leaf"),
            s("Hydrology & Water Resources", "flask"),
            s("Transportation Engineering", "globe"),
            s("Environmental Engineering", "leaf"),
            s("Estimation & Costing", "calculator"),
          ],
          4: [
            s("Design of Steel Structures", "building"),
            s("Foundation Engineering", "building"),
            s("Construction Management", "chart"),
            s("Prestressed Concrete", "building"),
            s("Project Work", "layers"),
          ],
        },
      },
      { id: "electrical", label: "Electrical", years: {} },
      { id: "aerospace", label: "Aerospace", years: {} },
      { id: "chemical", label: "Chemical", years: {} },
      { id: "aiml", label: "AI / Machine Learning", years: {} },
      { id: "other", label: "Other engineering", years: {} },
    ],
  },
  {
    id: "architecture",
    label: "Architecture",
    blurb: "Space, structure and the built environment",
    accent: "terracotta",
    vocabulary: { practical: "Studios", assessment: "Juries", assignment: "Sheets" },
    degrees: ["B.Arch", "M.Arch"],
    years: 5,
    common: {},
    disciplines: [
      {
        id: "architecture",
        label: "Architecture",
        years: {
          1: [
            s("Architectural Design Studio I", "compass"),
            s("Architectural Graphics", "pen"),
            s("Building Construction I", "building"),
            s("History of Architecture I", "book"),
            s("Structures I", "building"),
            s("Visual Arts & Model Making", "cube"),
            s("Climatology", "leaf"),
          ],
          2: [
            s("Architectural Design Studio II", "compass"),
            s("Building Construction II", "building"),
            s("Structures II", "building"),
            s("History of Architecture II", "book"),
            s("Building Services I", "gear"),
            s("Surveying & Leveling", "compass"),
          ],
          3: [
            s("Architectural Design Studio III", "compass"),
            s("Environmental Services", "leaf"),
            s("Structures III", "building"),
            s("Building Technology", "building"),
            s("Landscape Design", "leaf"),
            s("Architectural Theory", "book"),
            s("Computer Applications in Architecture", "cube"),
          ],
          4: [
            s("Architectural Design Studio IV", "compass"),
            s("Urban Design", "globe"),
            s("Specifications & Estimation", "calculator"),
            s("Professional Practice", "scale"),
            s("Housing", "building"),
            s("Sustainable Architecture", "leaf"),
          ],
          5: [
            s("Architectural Thesis", "compass"),
            s("Architectural Conservation", "book"),
            s("Professional Ethics & Law", "scale"),
            s("Elective", "layers"),
          ],
        },
      },
      { id: "interior", label: "Interior Architecture", years: {} },
      { id: "urban", label: "Urban Planning", years: {} },
    ],
  },
  {
    id: "design",
    label: "Design",
    blurb: "Products, interfaces, stories and worlds",
    accent: "rose",
    vocabulary: { practical: "Studios", assessment: "Crits", assignment: "Briefs" },
    degrees: ["B.Des", "M.Des"],
    years: 4,
    common: { 1: designFoundation },
    disciplines: [
      {
        id: "product",
        label: "Product Design",
        years: {
          2: [
            s("Product Design Studio I", "cube"),
            s("Ergonomics & Human Factors", "brain"),
            s("Materials & Processes", "wrench"),
            s("Form Studies", "palette"),
            s("CAD for Designers", "cube"),
            s("Design Research", "book"),
          ],
          3: [
            s("Product Design Studio II", "cube"),
            s("Manufacturing Processes", "wrench"),
            s("Design for Sustainability", "leaf"),
            s("Prototyping", "gear"),
            s("User Research", "brain"),
            s("Product Semantics", "type"),
          ],
          4: [
            s("Capstone Project", "layers"),
            s("Design Management", "chart"),
            s("Portfolio & Practice", "palette"),
            s("Elective", "book"),
          ],
        },
      },
      {
        id: "communication",
        label: "Communication Design",
        years: {
          2: [
            s("Typography", "type"),
            s("Visual Communication Studio", "palette"),
            s("Illustration", "pen"),
            s("Photography", "camera"),
            s("Print Production", "layers"),
            s("Design Research", "book"),
          ],
          3: [
            s("Branding & Identity", "palette"),
            s("Motion Graphics", "camera"),
            s("Editorial Design", "type"),
            s("Information Design", "chart"),
            s("Packaging Design", "cube"),
          ],
          4: [
            s("Capstone Project", "layers"),
            s("Design Management", "chart"),
            s("Portfolio & Practice", "palette"),
            s("Elective", "book"),
          ],
        },
      },
      {
        id: "ux",
        label: "UX / Interaction Design",
        years: {
          2: [
            s("Interaction Design Studio", "layers"),
            s("UI Fundamentals", "palette"),
            s("Human–Computer Interaction", "brain"),
            s("Information Architecture", "network"),
            s("Prototyping Tools", "code"),
            s("Design Research", "book"),
          ],
          3: [
            s("UX Research Methods", "brain"),
            s("Service Design", "network"),
            s("Usability Testing", "chart"),
            s("Front-End for Designers", "code"),
            s("Design Systems", "layers"),
          ],
          4: [
            s("Capstone Project", "layers"),
            s("Design Management", "chart"),
            s("Portfolio & Practice", "palette"),
            s("Elective", "book"),
          ],
        },
      },
      {
        id: "gamexr",
        label: "Game & XR Design (incl. VR)",
        years: {
          2: [
            s("Game Design Fundamentals", "cube"),
            s("3D Modelling", "cube"),
            s("Programming for Designers", "code"),
            s("Real-time Engines", "cpu"),
            s("Level Design", "compass"),
            s("Digital Art", "palette"),
          ],
          3: [
            s("XR Design (VR / AR)", "cube"),
            s("Interactive Narrative", "book"),
            s("Shaders & VFX", "atom"),
            s("Spatial Audio", "network"),
            s("Playtesting & UX", "brain"),
            s("Game Production", "chart"),
          ],
          4: [
            s("Capstone Project", "layers"),
            s("Studio Practice", "gear"),
            s("Portfolio & Practice", "palette"),
            s("Elective", "book"),
          ],
        },
      },
    ],
  },
  field("sciences", "Sciences", "Physics, chemistry, biology and maths", "teal", "Practicals", "Exams", "Assignments", ["B.Sc", "M.Sc"], 3),
  field("commerce", "Commerce & Management", "Business, finance and enterprise", "iris", "Case work", "Exams", "Assignments", ["B.Com", "BBA", "MBA"], 3),
  field("medicine", "Medicine & Health", "Clinical, pharmaceutical and life sciences", "teal", "Clinicals", "Exams", "Assignments", ["MBBS", "B.Pharm", "BDS"], 5),
  field("law", "Law", "Statutes, cases and advocacy", "iris", "Moots", "Exams", "Papers", ["LLB", "BA LLB"], 5),
  field("arts", "Arts & Humanities", "Literature, society, language and culture", "rose", "Seminars", "Exams", "Essays", ["BA", "MA"], 3),
  field("other", "Something else", "Start broad and name your own subjects", "iris", "Practicals", "Exams", "Assignments", [], 4),
];

/** Compact builder for the generic (uncurated) fields. */
function field(
  id: FieldId,
  label: string,
  blurb: string,
  accent: AccentKey,
  practical: string,
  assessment: string,
  assignment: string,
  degrees: string[],
  years: number,
): SeedField {
  return {
    id,
    label,
    blurb,
    accent,
    vocabulary: { practical, assessment, assignment },
    degrees,
    years,
    common: {},
    disciplines: [],
  };
}

// ------------------------------------------------------------------ accessors

export const CATALOG: readonly SeedField[] = FIELDS;

export function getField(id: FieldId): SeedField {
  const f = FIELDS.find((x) => x.id === id);
  if (!f) throw new Error(`Unknown field: ${id}`);
  return f;
}

export function listDisciplines(fieldId: FieldId): SeedDiscipline[] {
  return getField(fieldId).disciplines;
}

/**
 * The pre-ticked subject list for onboarding step 6.
 * Order of precedence: discipline+year -> field common+year -> the field's general
 * programme (a discipline whose id equals the field id, e.g. Architecture) -> generic.
 * `discipline = null` means "keep it broad".
 */
export function seedSubjectsFor(
  fieldId: FieldId,
  discipline: string | null,
  year: number,
): SeedSubject[] {
  const f = getField(fieldId);
  const d = discipline ? f.disciplines.find((x) => x.id === discipline) : undefined;
  const general = f.disciplines.find((x) => x.id === f.id);
  return d?.years[year] ?? f.common[year] ?? general?.years[year] ?? GENERIC_SUBJECTS;
}

/** Cycle the 10 identity colours so neighbours differ. */
export function subjectColorAt(index: number): SubjectColor {
  return `subject-${(index % 10) + 1}` as SubjectColor;
}

/** Seeds with colours assigned — ready to feed `repos.subjects.bulkCreate`. */
export function buildSeedSubjects(
  fieldId: FieldId,
  discipline: string | null,
  year: number,
): Array<SeedSubject & { color: SubjectColor }> {
  return seedSubjectsFor(fieldId, discipline, year).map((subj, i) => ({
    ...subj,
    color: subjectColorAt(i),
  }));
}
