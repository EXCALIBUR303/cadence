import Dexie, { type EntityTable } from "dexie";
import type {
  BlobRecord,
  Deadline,
  Exam,
  FocusLogEntry,
  Highlight,
  Material,
  MaterialGroup,
  Note,
  PageText,
  Reminder,
  Semester,
  SlotException,
  StudySession,
  Subject,
  TimetableSlot,
  User,
} from "./types";

/**
 * INTERNAL. UI code must never import this file or `dexie` — go through
 * `@/lib/repositories` (enforced by an ESLint rule). This is what keeps the
 * Phase 2 Supabase swap contained.
 */
export class CadenceDB extends Dexie {
  users!: EntityTable<User, "id">;
  semesters!: EntityTable<Semester, "id">;
  subjects!: EntityTable<Subject, "id">;
  materialGroups!: EntityTable<MaterialGroup, "id">;
  materials!: EntityTable<Material, "id">;
  blobs!: EntityTable<BlobRecord, "id">;
  notes!: EntityTable<Note, "id">;
  highlights!: EntityTable<Highlight, "id">;
  studySessions!: EntityTable<StudySession, "id">;
  timetableSlots!: EntityTable<TimetableSlot, "id">;
  slotExceptions!: EntityTable<SlotException, "id">;
  exams!: EntityTable<Exam, "id">;
  deadlines!: EntityTable<Deadline, "id">;
  reminders!: EntityTable<Reminder, "id">;
  pageText!: EntityTable<PageText, "id">;
  focusLog!: EntityTable<FocusLogEntry, "id">;

  constructor(name = "cadence") {
    // Dexie 4 shares query results between live queries. Two live queries that run an
    // overlapping read (the Pulse's reminder bundle and a screen's own data) made the
    // second one stop receiving updates after its first refresh, so edits on that screen
    // silently never appeared. Data here is small and local; correctness wins, so the
    // shared cache is off.
    super(name, { cache: "disabled" });
    this.version(1).stores({
      users: "id",
      semesters: "id, userId",
      subjects: "id, semesterId, order",
      materialGroups: "id, subjectId, order",
      materials: "id, subjectId, groupId, updatedAt",
      blobs: "id",
      notes: "id, subjectId, materialId",
      highlights: "id, materialId, page",
      studySessions: "id, materialId, startedAt",
      timetableSlots: "id, semesterId, subjectId, dayOfWeek",
      slotExceptions: "id, slotId, date",
      exams: "id, subjectId, startsAt, status",
      deadlines: "id, subjectId, dueAt, done",
      reminders: "id, sourceId, [sourceType+sourceId]",
    });
    // v2 (stage 7b): the text of every PDF page, for ⌘K. Nothing else changes, and nothing in
    // v1 data needs rewriting: the new table starts empty and is filled in the background.
    this.version(2).stores({
      pageText: "id, materialId, page",
    });
    // v3 (V3 task 8): one row per focus block, finished or stopped early, for the Progress charts
    // (docs/v3/ARCHITECTURE.md §4.2). Additive: nothing in v2 data needs rewriting, and the new
    // table starts empty.
    this.version(3).stores({
      focusLog: "id, startedAt, subjectId, materialId",
    });
  }
}
