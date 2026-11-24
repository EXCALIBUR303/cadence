import type { FocusLogEntry, ID, Material, MaterialGroup, StudySession, Subject } from "@/lib/db/types";
import type { Repositories } from "@/lib/repositories/create";

/** Study-progress data Today needs on top of the reminder feed. */
export interface Coverage {
  revised: number;
  total: number;
}

export interface NextMaterial {
  id: ID;
  title: string;
  subjectId: ID;
}

/** One unit of a subject (in unit order) with how much of it is revised. */
export interface UnitProgress {
  groupId: ID;
  name: string;
  revised: number;
  total: number;
}

/** A unit in an exam's scope: its progress and the first PDF in it still to revise. */
export interface ExamUnit extends UnitProgress {
  next?: NextMaterial;
}

/**
 * What the Today tiles need that the Register does not: the semester's dates and the raw rows the
 * analytics functions read (`lib/analytics`). Today's tiles and the Progress page share those
 * functions, so a number can never differ between the two screens.
 */
export interface TileInputs {
  semester?: { startDate: string; endDate: string };
  groups: MaterialGroup[];
  materials: Material[];
  sessions: StudySession[];
  /** every focus block (a small table; the analytics pick the days they need) */
  focus: FocusLogEntry[];
}

export interface TodayExtras {
  /** revised / total materials per subject (ring on each card) */
  subjectCoverage: Record<ID, Coverage>;
  /** per upcoming exam: coverage of its syllabus and the next thing to revise */
  examCoverage: Record<ID, Coverage & { next?: NextMaterial }>;
  /** per upcoming exam: the units in its scope, in order (the whole subject when no syllabus is set) */
  examUnits: Record<ID, ExamUnit[]>;
  /** per subject: its units in order, with revised/total (Register expand, later the exam ticks) */
  subjectUnits: Record<ID, UnitProgress[]>;
  /** per subject: when a PDF of it was last opened for study (epoch ms) */
  lastStudied: Record<ID, number>;
  /** per subject: the PDF and page its latest study session left off at */
  resumeBySubject: Record<ID, { materialId: ID; title: string; page: number }>;
  /** the most recent study session, if the material still exists */
  resume?: { materialId: ID; subjectId: ID; subjectName: string; title: string; page: number; pageCount: number };
  /** the rows behind the tiles (absent until the first read, or before a semester exists) */
  tiles?: TileInputs;
}

export const EMPTY_EXTRAS: TodayExtras = { subjectCoverage: {}, examCoverage: {}, examUnits: {}, subjectUnits: {}, lastStudied: {}, resumeBySubject: {} };

/** Materials in reading order: by unit (group order), then their order; unsorted last. */
export function inReadingOrder(materials: Material[], groupOrder: Map<ID, number>): Material[] {
  const rank = (m: Material) => (m.groupId !== undefined ? (groupOrder.get(m.groupId) ?? Infinity) : Infinity);
  return [...materials].sort((a, b) => {
    const ra = rank(a);
    const rb = rank(b);
    return ra === rb ? a.order - b.order : ra < rb ? -1 : 1;
  });
}

/**
 * The materials that count towards an exam: those in the units it covers, or the whole subject
 * while no units are chosen yet. Today's exam card and the Progress page both use this, so the
 * two can never disagree about what an exam covers.
 */
export function examScope<M extends Pick<Material, "groupId">>(exam: { syllabusGroupIds: ID[] }, materials: M[]): M[] {
  return exam.syllabusGroupIds.length ? materials.filter((m) => m.groupId !== undefined && exam.syllabusGroupIds.includes(m.groupId)) : materials;
}

/**
 * Read everything Today needs about study progress. Used inside a live query, so it
 * re-runs when materials, sessions, exams or subjects change.
 */
export async function loadTodayExtras(repos: Repositories): Promise<TodayExtras> {
  const user = await repos.users.current();
  const semester = user ? await repos.semesters.current(user.id) : undefined;
  if (!semester) return EMPTY_EXTRAS;

  const subjects = (await repos.subjects.listBySemester(semester.id)) as Subject[];
  const subjectIds = new Set(subjects.map((s) => s.id));
  const exams = (await repos.exams.listAll()).filter((e) => e.status === "upcoming" && subjectIds.has(e.subjectId));

  const perSubject = new Map<ID, { groups: Map<ID, number>; groupList: MaterialGroup[]; materials: Material[] }>();
  for (const s of subjects) {
    const [groups, materials] = await Promise.all([
      repos.materialGroups.listBySubject(s.id),
      repos.materials.listBySubject(s.id),
    ]);
    perSubject.set(s.id, { groups: new Map(groups.map((g) => [g.id, g.order])), groupList: [...groups].sort((a, b) => a.order - b.order), materials });
  }

  const subjectCoverage: TodayExtras["subjectCoverage"] = {};
  for (const [id, { materials }] of perSubject) {
    subjectCoverage[id] = {
      revised: materials.filter((m) => m.revisionState === "revised").length,
      total: materials.length,
    };
  }

  const subjectUnits: TodayExtras["subjectUnits"] = {};
  for (const [id, { groupList, materials }] of perSubject) {
    subjectUnits[id] = groupList.map((g) => {
      const inUnit = materials.filter((m) => m.groupId === g.id);
      return { groupId: g.id, name: g.name, revised: inUnit.filter((m) => m.revisionState === "revised").length, total: inUnit.length };
    });
  }

  const examCoverage: TodayExtras["examCoverage"] = {};
  const examUnits: TodayExtras["examUnits"] = {};
  for (const e of exams) {
    const entry = perSubject.get(e.subjectId);
    if (!entry) continue;
    const scope = examScope(e, entry.materials);
    const ordered = inReadingOrder(scope, entry.groups);
    examUnits[e.id] = entry.groupList
      .filter((g) => !e.syllabusGroupIds.length || e.syllabusGroupIds.includes(g.id))
      .map((g) => {
        const inUnit = inReadingOrder(entry.materials.filter((m) => m.groupId === g.id), entry.groups);
        const nextInUnit = inUnit.find((m) => m.revisionState !== "revised");
        return {
          groupId: g.id,
          name: g.name,
          revised: inUnit.filter((m) => m.revisionState === "revised").length,
          total: inUnit.length,
          next: nextInUnit ? { id: nextInUnit.id, title: nextInUnit.title, subjectId: e.subjectId } : undefined,
        };
      });
    const nextUp = ordered.find((m) => m.revisionState !== "revised");
    examCoverage[e.id] = {
      revised: scope.filter((m) => m.revisionState === "revised").length,
      total: scope.length,
      next: nextUp ? { id: nextUp.id, title: nextUp.title, subjectId: e.subjectId } : undefined,
    };
  }

  let resume: TodayExtras["resume"];
  const session = await repos.studySessions.latest();
  if (session) {
    const material = await repos.materials.get(session.materialId);
    const subject = material ? subjects.find((s) => s.id === material.subjectId) : undefined;
    if (material && subject) {
      resume = {
        materialId: material.id,
        subjectId: subject.id,
        subjectName: subject.name,
        title: material.title,
        page: material.lastPage,
        pageCount: material.pageCount,
      };
    }
  }

  // last studied + per-subject resume, from every session whose material still exists
  const lastStudied: TodayExtras["lastStudied"] = {};
  const resumeBySubject: TodayExtras["resumeBySubject"] = {};
  const materialById = new Map<ID, Material>();
  for (const { materials } of perSubject.values()) for (const m of materials) materialById.set(m.id, m);
  for (const sess of await repos.studySessions.listAll()) {
    const m = materialById.get(sess.materialId);
    if (!m) continue; // deleted material, or one from another semester
    if (sess.startedAt >= (lastStudied[m.subjectId] ?? 0)) {
      lastStudied[m.subjectId] = sess.startedAt;
      resumeBySubject[m.subjectId] = { materialId: m.id, title: m.title, page: m.lastPage };
    }
  }

  const allSessions = await repos.studySessions.listAll();
  const tiles: TileInputs = {
    semester: { startDate: semester.startDate, endDate: semester.endDate },
    groups: [...perSubject.values()].flatMap((p) => p.groupList),
    materials: [...perSubject.values()].flatMap((p) => p.materials),
    sessions: allSessions,
    focus: await repos.focusLog.listAll(),
  };

  return { subjectCoverage, examCoverage, examUnits, subjectUnits, lastStudied, resumeBySubject, resume, tiles };
}
