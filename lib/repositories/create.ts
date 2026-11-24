import { liveQuery } from "dexie";
import type { CadenceDB } from "@/lib/db/schema";
import type {
  Deadline,
  EpochMs,
  Exam,
  ExamStatus,
  FocusLogEntry,
  Highlight,
  HHmm,
  ID,
  ISODate,
  Material,
  MaterialGroup,
  Note,
  PageText,
  Reminder,
  ReminderChannel,
  ReminderSourceType,
  RevisionState,
  Semester,
  SlotException,
  StudySession,
  Subject,
  TimetableSlot,
  User,
} from "@/lib/db/types";

import { DEFAULT_OFFSETS } from "@/lib/schedule/reminders";

const uid = (): ID => crypto.randomUUID();
const now = (): EpochMs => Date.now();

/** Input type: everything except `id` (optional, generated when absent). */
type Input<T extends { id: ID }, Omitted extends keyof T = never> = Omit<T, "id" | Omitted> & {
  id?: ID;
};

function sortBy<T>(rows: T[], key: (r: T) => number): T[] {
  return [...rows].sort((a, b) => key(a) - key(b));
}

/**
 * All persistence for Cadence. One factory so tests can inject an isolated DB and
 * Phase 2 can supply a Supabase-backed implementation with the same shape.
 */
export function createRepositories(db: CadenceDB) {
  // ---------------------------------------------------------------- users
  const users = {
    /** Cadence is single-user on-device in the MVP. */
    async current(): Promise<User | undefined> {
      return (await db.users.toCollection().first()) ?? undefined;
    },
    async save(input: Input<User, "createdAt"> & { createdAt?: EpochMs }): Promise<User> {
      const existing = await users.current();
      const user: User = {
        ...input,
        id: input.id ?? existing?.id ?? uid(),
        createdAt: input.createdAt ?? existing?.createdAt ?? now(),
      };
      await db.users.put(user);
      return user;
    },
    async update(id: ID, patch: Partial<Omit<User, "id">>): Promise<void> {
      await db.users.update(id, patch);
    },
  };

  // ------------------------------------------------------------- semesters
  const semesters = {
    async create(input: Input<Semester>): Promise<Semester> {
      const row: Semester = { ...input, id: input.id ?? uid() };
      await db.semesters.add(row);
      return row;
    },
    get: (id: ID) => db.semesters.get(id),
    listByUser: (userId: ID) => db.semesters.where("userId").equals(userId).toArray(),
    /** Most recent semester (by start date) for a user. */
    async current(userId: ID): Promise<Semester | undefined> {
      const all = await semesters.listByUser(userId);
      return all.sort((a, b) => b.startDate.localeCompare(a.startDate))[0];
    },
    async update(id: ID, patch: Partial<Omit<Semester, "id">>): Promise<void> {
      await db.semesters.update(id, patch);
    },
    async addHoliday(id: ID, date: ISODate): Promise<void> {
      const s = await db.semesters.get(id);
      if (s && !s.holidays.includes(date)) {
        await db.semesters.update(id, { holidays: [...s.holidays, date].sort() });
      }
    },
    async removeHoliday(id: ID, date: ISODate): Promise<void> {
      const s = await db.semesters.get(id);
      if (s) await db.semesters.update(id, { holidays: s.holidays.filter((d) => d !== date) });
    },
    /** The timetable photo behind Trace mode, stored beside the PDFs under `trace:<semesterId>`. */
    async setTracePhoto(id: ID, data: Blob): Promise<void> {
      await db.blobs.put({ id: `trace:${id}`, data });
    },
    async getTracePhoto(id: ID): Promise<Blob | undefined> {
      return (await db.blobs.get(`trace:${id}`))?.data;
    },
    async clearTracePhoto(id: ID): Promise<void> {
      await db.blobs.delete(`trace:${id}`);
    },
    async remove(id: ID): Promise<void> {
      const subs = await db.subjects.where("semesterId").equals(id).primaryKeys();
      for (const sid of subs) await subjects.remove(sid);
      const slotIds = await db.timetableSlots.where("semesterId").equals(id).primaryKeys();
      for (const slotId of slotIds) await slots.remove(slotId);
      await db.blobs.delete(`trace:${id}`);
      await db.semesters.delete(id);
    },
  };

  // -------------------------------------------------------------- subjects
  const subjects = {
    async create(
      input: Input<Subject, "createdAt" | "updatedAt" | "order" | "archived"> &
        Partial<Pick<Subject, "order" | "archived">>,
    ): Promise<Subject> {
      const siblings = await db.subjects.where("semesterId").equals(input.semesterId).toArray();
      const t = now();
      const row: Subject = {
        ...input,
        id: input.id ?? uid(),
        order: input.order ?? siblings.reduce((m, s) => Math.max(m, s.order), -1) + 1,
        archived: input.archived ?? false,
        createdAt: t,
        updatedAt: t,
      };
      await db.subjects.add(row);
      return row;
    },
    async bulkCreate(
      semesterId: ID,
      items: Array<Pick<Subject, "name" | "color" | "glyph"> & Partial<Pick<Subject, "code">>>,
    ): Promise<Subject[]> {
      const out: Subject[] = [];
      for (const it of items) out.push(await subjects.create({ semesterId, ...it }));
      return out;
    },
    get: (id: ID) => db.subjects.get(id),
    async listBySemester(semesterId: ID, opts: { includeArchived?: boolean } = {}): Promise<Subject[]> {
      const rows = await db.subjects.where("semesterId").equals(semesterId).toArray();
      return sortBy(rows, (r) => r.order).filter((r) => opts.includeArchived || !r.archived);
    },
    async update(id: ID, patch: Partial<Omit<Subject, "id" | "createdAt">>): Promise<void> {
      await db.subjects.update(id, { ...patch, updatedAt: now() });
    },
    /** Persist a new ordering: `ids[0]` gets order 0, and so on. */
    async reorder(ids: ID[]): Promise<void> {
      await db.transaction("rw", db.subjects, async () => {
        for (let i = 0; i < ids.length; i++) await db.subjects.update(ids[i], { order: i });
      });
    },
    /** Deletes the subject and everything that hangs off it. */
    async remove(id: ID): Promise<void> {
      const mats = await db.materials.where("subjectId").equals(id).primaryKeys();
      for (const mid of mats) await materials.remove(mid);
      const slotIds = await db.timetableSlots.where("subjectId").equals(id).primaryKeys();
      for (const slotId of slotIds) await slots.remove(slotId);
      const examIds = await db.exams.where("subjectId").equals(id).primaryKeys();
      for (const eid of examIds) await exams.remove(eid);
      const dlIds = await db.deadlines.where("subjectId").equals(id).primaryKeys();
      for (const did of dlIds) await deadlines.remove(did);
      await db.transaction("rw", [db.materialGroups, db.notes, db.subjects], async () => {
        await db.materialGroups.where("subjectId").equals(id).delete();
        await db.notes.where("subjectId").equals(id).delete();
        await db.subjects.delete(id);
      });
    },
  };

  // --------------------------------------------------------- material groups
  const materialGroups = {
    async create(input: Input<MaterialGroup, "order"> & Partial<Pick<MaterialGroup, "order">>): Promise<MaterialGroup> {
      const siblings = await db.materialGroups.where("subjectId").equals(input.subjectId).toArray();
      const row: MaterialGroup = {
        ...input,
        id: input.id ?? uid(),
        order: input.order ?? siblings.reduce((m, s) => Math.max(m, s.order), -1) + 1,
      };
      await db.materialGroups.add(row);
      return row;
    },
    get: (id: ID) => db.materialGroups.get(id),
    async listBySubject(subjectId: ID): Promise<MaterialGroup[]> {
      return sortBy(await db.materialGroups.where("subjectId").equals(subjectId).toArray(), (g) => g.order);
    },
    async rename(id: ID, name: string): Promise<void> {
      await db.materialGroups.update(id, { name });
    },
    async reorder(ids: ID[]): Promise<void> {
      await db.transaction("rw", db.materialGroups, async () => {
        for (let i = 0; i < ids.length; i++) await db.materialGroups.update(ids[i], { order: i });
      });
    },
    /** Materials in the group fall back to "unsorted"; exams drop it from their syllabus. */
    async remove(id: ID): Promise<void> {
      await db.transaction("rw", [db.materialGroups, db.materials, db.exams], async () => {
        await db.materials.where("groupId").equals(id).modify({ groupId: undefined });
        await db.exams
          .filter((e) => e.syllabusGroupIds.includes(id))
          .modify((e) => {
            e.syllabusGroupIds = e.syllabusGroupIds.filter((g) => g !== id);
          });
        await db.materialGroups.delete(id);
      });
    },
  };

  // -------------------------------------------------------------- materials
  const materials = {
    /** Create a material; for PDFs pass the file so it is stored in the `blobs` table. */
    async create(
      input: Input<Material, "createdAt" | "updatedAt" | "order" | "lastPage" | "revisionState" | "blobRef"> &
        Partial<Pick<Material, "order" | "lastPage" | "revisionState">>,
      blob?: Blob,
    ): Promise<Material> {
      const id = input.id ?? uid();
      const siblings = await db.materials.where("subjectId").equals(input.subjectId).toArray();
      const t = now();
      const row: Material = {
        ...input,
        id,
        blobRef: blob ? id : undefined,
        order: input.order ?? siblings.reduce((m, s) => Math.max(m, s.order), -1) + 1,
        lastPage: input.lastPage ?? 1,
        revisionState: input.revisionState ?? "none",
        createdAt: t,
        updatedAt: t,
      };
      await db.transaction("rw", [db.materials, db.blobs], async () => {
        if (blob) await db.blobs.put({ id, data: blob });
        await db.materials.add(row);
      });
      return row;
    },
    get: (id: ID) => db.materials.get(id),
    async listBySubject(subjectId: ID): Promise<Material[]> {
      return sortBy(await db.materials.where("subjectId").equals(subjectId).toArray(), (m) => m.order);
    },
    /** `groupId` undefined = the "Unsorted" bucket. */
    async listByGroup(subjectId: ID, groupId: ID | undefined): Promise<Material[]> {
      const all = await materials.listBySubject(subjectId);
      return all.filter((m) => m.groupId === groupId);
    },
    async getBlob(id: ID): Promise<Blob | undefined> {
      return (await db.blobs.get(id))?.data;
    },
    /** Page-1 preview image, stored beside the PDF under `thumb:<id>`. */
    async setThumbnail(id: ID, data: Blob): Promise<void> {
      await db.blobs.put({ id: `thumb:${id}`, data });
    },
    async getThumbnail(id: ID): Promise<Blob | undefined> {
      return (await db.blobs.get(`thumb:${id}`))?.data;
    },
    /**
     * Persist a whole board layout in one transaction: each entry is a unit (`groupId`
     * undefined = Unsorted) and the material ids in their order. Materials not listed
     * are left alone.
     */
    async applyLayout(layout: Array<{ groupId?: ID; ids: ID[] }>): Promise<void> {
      const now = Date.now();
      await db.transaction("rw", db.materials, async () => {
        for (const { groupId, ids } of layout) {
          for (let i = 0; i < ids.length; i++) {
            const row = await db.materials.get(ids[i]);
            if (!row) continue;
            if (row.groupId === groupId && row.order === i) continue; // unchanged: keep updatedAt
            await db.materials.update(ids[i], { groupId, order: i, updatedAt: now });
          }
        }
      });
    },
    async update(id: ID, patch: Partial<Omit<Material, "id" | "createdAt">>): Promise<void> {
      await db.materials.update(id, { ...patch, updatedAt: now() });
    },
    async setLastPage(id: ID, page: number): Promise<void> {
      await materials.update(id, { lastPage: page });
    },
    async setRevision(id: ID, revisionState: RevisionState): Promise<void> {
      await materials.update(id, { revisionState });
    },
    /**
     * Move a material to `groupId` and rewrite the order of that group.
     * `orderedIds` is the full desired order of the destination group (including `id`).
     */
    async moveToGroup(id: ID, groupId: ID | undefined, orderedIds: ID[]): Promise<void> {
      await db.transaction("rw", db.materials, async () => {
        await db.materials.update(id, { groupId, updatedAt: now() });
        for (let i = 0; i < orderedIds.length; i++) await db.materials.update(orderedIds[i], { order: i });
      });
    },
    async reorder(orderedIds: ID[]): Promise<void> {
      await db.transaction("rw", db.materials, async () => {
        for (let i = 0; i < orderedIds.length; i++) await db.materials.update(orderedIds[i], { order: i });
      });
    },
    /** Revised / total materials across the given groups — feeds the exam coverage ring. */
    async coverage(groupIds: ID[]): Promise<{ revised: number; total: number }> {
      if (groupIds.length === 0) return { revised: 0, total: 0 };
      const rows = await db.materials.where("groupId").anyOf(groupIds).toArray();
      return { revised: rows.filter((m) => m.revisionState === "revised").length, total: rows.length };
    },
    async remove(id: ID): Promise<void> {
      await db.transaction(
        "rw",
        [db.materials, db.blobs, db.notes, db.highlights, db.studySessions, db.pageText],
        async () => {
          await db.blobs.bulkDelete([id, `thumb:${id}`]);
          await db.pageText.where("materialId").equals(id).delete();
          await db.notes.where("materialId").equals(id).delete();
          await db.highlights.where("materialId").equals(id).delete();
          await db.studySessions.where("materialId").equals(id).delete();
          await db.materials.delete(id);
        },
      );
    },
  };

  // ------------------------------------------------------------------ notes
  const notes = {
    listAll: () => db.notes.toArray(),
    forMaterial: (materialId: ID) => db.notes.where("materialId").equals(materialId).first(),
    /** Free subject notes (not attached to a material). */
    async forSubject(subjectId: ID): Promise<Note | undefined> {
      return db.notes.where("subjectId").equals(subjectId).filter((n) => !n.materialId).first();
    },
    /** Upsert: one note per material, one free note per subject. */
    async save(input: { subjectId: ID; materialId?: ID; doc: unknown }): Promise<Note> {
      const existing = input.materialId
        ? await notes.forMaterial(input.materialId)
        : await notes.forSubject(input.subjectId);
      const row: Note = {
        id: existing?.id ?? uid(),
        subjectId: input.subjectId,
        materialId: input.materialId,
        doc: input.doc,
        updatedAt: now(),
      };
      await db.notes.put(row);
      return row;
    },
  };

  // ------------------------------------------------------------- highlights
  const highlights = {
    async create(input: Input<Highlight>): Promise<Highlight> {
      const row: Highlight = { ...input, id: input.id ?? uid() };
      await db.highlights.add(row);
      return row;
    },
    listByMaterial: (materialId: ID) => db.highlights.where("materialId").equals(materialId).toArray(),
    remove: (id: ID) => db.highlights.delete(id),
  };

  // --------------------------------------------------------- study sessions
  const studySessions = {
    async start(materialId: ID): Promise<StudySession> {
      const row: StudySession = {
        id: uid(),
        materialId,
        startedAt: now(),
        pagesViewed: [],
        focusBlocks: 0,
      };
      await db.studySessions.add(row);
      return row;
    },
    async end(id: ID, pagesViewed: number[], focusBlocks = 0): Promise<void> {
      await db.studySessions.update(id, { endedAt: now(), pagesViewed, focusBlocks });
    },
    listByMaterial: (materialId: ID) => db.studySessions.where("materialId").equals(materialId).toArray(),
    /** Every session, oldest first: Today derives "last studied" and per-subject Resume from it. */
    listAll: () => db.studySessions.orderBy("startedAt").toArray(),
    /**
     * Add finished sessions as they were (a dev demo history, and later an import): nothing is
     * started or ended, so the rows keep their own times.
     */
    addMany: (rows: StudySession[]) => db.studySessions.bulkAdd(rows),
    /** Most recently started session overall — powers the "Continue" strip. */
    async latest(): Promise<StudySession | undefined> {
      return db.studySessions.orderBy("startedAt").last();
    },
    /** Total study time for a set of materials (ms). Open sessions are ignored. */
    async totalMs(materialIds: ID[]): Promise<number> {
      if (materialIds.length === 0) return 0;
      const rows = await db.studySessions.where("materialId").anyOf(materialIds).toArray();
      return rows.reduce((sum, s) => sum + (s.endedAt ? s.endedAt - s.startedAt : 0), 0);
    },
  };

  // -------------------------------------------------------- timetable slots
  const slots = {
    async create(input: Input<TimetableSlot>): Promise<TimetableSlot> {
      // "HH:mm" strings compare correctly; a slot must end after it starts, on the same day.
      if (input.end <= input.start) {
        throw new Error(`Timetable slot must end after it starts (${input.start}–${input.end})`);
      }
      const row: TimetableSlot = { ...input, id: input.id ?? uid() };
      await db.timetableSlots.add(row);
      return row;
    },
    /** Several slots in one transaction (repeat-on-days, copy). All are validated first: none or all. */
    async createMany(inputs: Array<Input<TimetableSlot>>): Promise<TimetableSlot[]> {
      for (const input of inputs) {
        if (input.end <= input.start) {
          throw new Error(`Timetable slot must end after it starts (${input.start}–${input.end})`);
        }
      }
      const rows = inputs.map((i): TimetableSlot => ({ ...i, id: i.id ?? uid() }));
      await db.timetableSlots.bulkAdd(rows);
      return rows;
    },
    /**
     * A reviewed import (calendar file, photo): new subjects, slots, their left-out / moved /
     * extra dates and learned aliases, in one transaction. Validated first; all or none.
     */
    async importPlan(plan: {
      subjects: Subject[];
      slots: TimetableSlot[];
      exceptions: SlotException[];
      aliases: Array<{ subjectId: ID; alias: string }>;
    }): Promise<void> {
      for (const s of plan.slots) {
        if (s.end <= s.start) throw new Error(`Timetable slot must end after it starts (${s.start}–${s.end})`);
      }
      for (const e of plan.exceptions) {
        if (e.newStart && e.newEnd && e.newEnd <= e.newStart) throw new Error(`A class must end after it starts (${e.newStart}–${e.newEnd})`);
      }
      await db.transaction("rw", [db.subjects, db.timetableSlots, db.slotExceptions], async () => {
        if (plan.subjects.length) await db.subjects.bulkAdd(plan.subjects);
        if (plan.slots.length) await db.timetableSlots.bulkAdd(plan.slots);
        if (plan.exceptions.length) await db.slotExceptions.bulkAdd(plan.exceptions);
        for (const a of plan.aliases) {
          const s = await db.subjects.get(a.subjectId);
          if (!s) throw new Error("A subject in this import no longer exists");
          if (!s.aliases?.includes(a.alias)) await db.subjects.update(s.id, { aliases: [...(s.aliases ?? []), a.alias], updatedAt: now() });
        }
      });
    },
    get: (id: ID) => db.timetableSlots.get(id),
    listBySemester: (semesterId: ID) => db.timetableSlots.where("semesterId").equals(semesterId).toArray(),
    listBySubject: (subjectId: ID) => db.timetableSlots.where("subjectId").equals(subjectId).toArray(),
    async update(id: ID, patch: Partial<Omit<TimetableSlot, "id">>): Promise<void> {
      const current = await db.timetableSlots.get(id);
      const start = patch.start ?? current?.start;
      const end = patch.end ?? current?.end;
      if (start && end && end <= start) {
        throw new Error(`Timetable slot must end after it starts (${start}–${end})`);
      }
      await db.timetableSlots.update(id, patch);
    },
    async remove(id: ID): Promise<void> {
      await db.transaction("rw", [db.timetableSlots, db.slotExceptions, db.reminders], async () => {
        await db.slotExceptions.where("slotId").equals(id).delete();
        await db.reminders.where("[sourceType+sourceId]").equals(["slot", id]).delete();
        await db.timetableSlots.delete(id);
      });
    },
  };

  // -------------------------------------------------------- slot exceptions
  const slotExceptions = {
    async listForSlots(slotIds: ID[]): Promise<SlotException[]> {
      if (slotIds.length === 0) return [];
      return db.slotExceptions.where("slotId").anyOf(slotIds).toArray();
    },
    /** Inclusive date range. */
    listInRange: (from: ISODate, to: ISODate) => db.slotExceptions.where("date").between(from, to, true, true).toArray(),
    /**
     * "I'm skipping this class." Idempotent per slot+date. Skipping a moved class keeps the move
     * on the cancelled row, so `restore` can bring the class back at its moved time.
     */
    async cancel(slotId: ID, date: ISODate): Promise<SlotException> {
      const current = await db.slotExceptions
        .where("slotId")
        .equals(slotId)
        .filter((e) => e.date === date && e.type !== "extra")
        .first();
      const keep = current && current.type !== "extra" ? { newStart: current.newStart, newEnd: current.newEnd, room: current.room } : {};
      return slotExceptions.replace(slotId, date, { type: "cancelled", ...keep });
    },
    async move(slotId: ID, date: ISODate, newStart: HHmm, newEnd: HHmm, room?: string): Promise<SlotException> {
      return slotExceptions.replace(slotId, date, { type: "moved", newStart, newEnd, room });
    },
    async addExtra(slotId: ID, date: ISODate, newStart: HHmm, newEnd: HHmm, room?: string): Promise<SlotException> {
      const row: SlotException = { id: uid(), slotId, date, type: "extra", newStart, newEnd, room };
      await db.slotExceptions.add(row);
      return row;
    },
    async replace(
      slotId: ID,
      date: ISODate,
      fields: Pick<SlotException, "type"> & Partial<Omit<SlotException, "id" | "slotId" | "date" | "type">>,
    ): Promise<SlotException> {
      const row: SlotException = { id: uid(), slotId, date, ...fields };
      await db.transaction("rw", db.slotExceptions, async () => {
        await db.slotExceptions
          .where("slotId")
          .equals(slotId)
          .filter((e) => e.date === date && e.type !== "extra")
          .delete();
        await db.slotExceptions.add(row);
      });
      return row;
    },
    remove: (id: ID) => db.slotExceptions.delete(id),
    /**
     * Undo / Remove for one change: a skipped class that had been moved goes back to being moved;
     * anything else (a skip, a move, an extra class) is deleted.
     */
    async restore(id: ID): Promise<void> {
      await db.transaction("rw", db.slotExceptions, async () => {
        const row = await db.slotExceptions.get(id);
        if (!row) return;
        if (row.type === "cancelled" && row.newStart && row.newEnd) await db.slotExceptions.update(id, { type: "moved" });
        else await db.slotExceptions.delete(id);
      });
    },
  };

  // ------------------------------------------------------------------ exams
  const exams = {
    async create(input: Input<Exam, "status" | "syllabusGroupIds"> & Partial<Pick<Exam, "status" | "syllabusGroupIds">>): Promise<Exam> {
      const row: Exam = {
        ...input,
        id: input.id ?? uid(),
        status: input.status ?? "upcoming",
        syllabusGroupIds: input.syllabusGroupIds ?? [],
      };
      await db.exams.add(row);
      return row;
    },
    get: (id: ID) => db.exams.get(id),
    listBySubject: (subjectId: ID) => db.exams.where("subjectId").equals(subjectId).sortBy("startsAt"),
    /** Upcoming exams that have not finished yet, soonest first. */
    async upcoming(at: EpochMs): Promise<Exam[]> {
      const rows = await db.exams.where("status").equals("upcoming").toArray();
      return sortBy(
        rows.filter((e) => e.startsAt + (e.durationMin ?? 0) * 60_000 >= at),
        (e) => e.startsAt,
      );
    },
    listAll: () => db.exams.orderBy("startsAt").toArray(),
    async update(id: ID, patch: Partial<Omit<Exam, "id">>): Promise<void> {
      await db.exams.update(id, patch);
    },
    async setStatus(id: ID, status: ExamStatus): Promise<void> {
      await db.exams.update(id, { status });
    },
    async remove(id: ID): Promise<void> {
      await db.transaction("rw", [db.exams, db.reminders], async () => {
        await db.reminders.where("[sourceType+sourceId]").equals(["exam", id]).delete();
        await db.exams.delete(id);
      });
    },
  };

  // -------------------------------------------------------------- deadlines
  const deadlines = {
    async create(input: Input<Deadline, "done"> & Partial<Pick<Deadline, "done">>): Promise<Deadline> {
      const row: Deadline = { ...input, id: input.id ?? uid(), done: input.done ?? false };
      await db.deadlines.add(row);
      return row;
    },
    get: (id: ID) => db.deadlines.get(id),
    async listPending(): Promise<Deadline[]> {
      const rows = await db.deadlines.filter((d) => !d.done).toArray();
      return sortBy(rows, (d) => d.dueAt);
    },
    /** Every deadline, done or not, soonest first — the Schedule screen's list. */
    listAll: () => db.deadlines.orderBy("dueAt").toArray(),
    listBySubject: (subjectId: ID) => db.deadlines.where("subjectId").equals(subjectId).sortBy("dueAt"),
    listInRange: (from: EpochMs, to: EpochMs) => db.deadlines.where("dueAt").between(from, to, true, false).toArray(),
    async setDone(id: ID, done: boolean): Promise<void> {
      await db.deadlines.update(id, { done, doneAt: done ? now() : undefined });
    },
    async update(id: ID, patch: Partial<Omit<Deadline, "id">>): Promise<void> {
      await db.deadlines.update(id, patch);
    },
    async remove(id: ID): Promise<void> {
      await db.transaction("rw", [db.deadlines, db.reminders], async () => {
        await db.reminders.where("[sourceType+sourceId]").equals(["deadline", id]).delete();
        await db.deadlines.delete(id);
      });
    },
  };

  // -------------------------------------------------------------- reminders
  const reminders = {
    listAll: () => db.reminders.toArray(),
    forSource: (sourceType: ReminderSourceType, sourceId: ID) =>
      db.reminders.where("[sourceType+sourceId]").equals([sourceType, sourceId]).first(),
    /** Set the offsets for a source, creating the record if needed. `[]` turns reminders off. */
    async setOffsets(
      sourceType: ReminderSourceType,
      sourceId: ID,
      offsetsMin: number[],
      channel: ReminderChannel = "in_app",
    ): Promise<Reminder> {
      const existing = await reminders.forSource(sourceType, sourceId);
      const row: Reminder = { ...existing, id: existing?.id ?? uid(), sourceType, sourceId, offsetsMin, channel };
      await db.reminders.put(row);
      return row;
    },
    /** A user-configured alarm at an explicit time. */
    async createCustom(title: string, at: EpochMs, channel: ReminderChannel = "in_app"): Promise<Reminder> {
      const id = uid();
      const row: Reminder = { id, sourceType: "custom", sourceId: id, offsetsMin: [0], channel, title, at };
      await db.reminders.add(row);
      return row;
    },
    async snooze(id: ID, until: EpochMs): Promise<void> {
      await db.reminders.update(id, { snoozedUntil: until });
    },
    /** Snooze everything for a source; creates a record with the default offsets if none exists yet. */
    async snoozeSource(sourceType: ReminderSourceType, sourceId: ID, until: EpochMs): Promise<void> {
      const existing = await reminders.forSource(sourceType, sourceId);
      if (existing) {
        await db.reminders.update(existing.id, { snoozedUntil: until });
      } else {
        await db.reminders.add({
          id: uid(),
          sourceType,
          sourceId,
          offsetsMin: DEFAULT_OFFSETS[sourceType],
          channel: "in_app",
          snoozedUntil: until,
        });
      }
    },
    remove: (id: ID) => db.reminders.delete(id),
  };

  // -------------------------------------------------------------- focus log
  /** One row per focus block, finished or stopped early (schema v3); the Progress charts read it. */
  const focusLog = {
    async add(entry: Input<FocusLogEntry>): Promise<FocusLogEntry> {
      const row: FocusLogEntry = { ...entry, id: entry.id ?? uid() };
      await db.focusLog.add(row);
      return row;
    },
    addMany: (rows: FocusLogEntry[]) => db.focusLog.bulkAdd(rows),
    listAll: () => db.focusLog.orderBy("startedAt").toArray(),
    listSince: (from: EpochMs) => db.focusLog.where("startedAt").aboveOrEqual(from).toArray(),
    clear: () => db.focusLog.clear(),
  };

  // -------------------------------------------------------------- page text
  /** The text of each PDF page, for ⌘K (schema v2). See `PageText`. */
  const pageText = {
    /** Store some pages of a PDF (re-storing a page replaces it). */
    async put(materialId: ID, pages: Array<{ page: number; text: string }>): Promise<void> {
      if (pages.length === 0) return;
      // the PDF may have been deleted while it was being read: don't leave orphan rows
      await db.transaction("rw", [db.materials, db.pageText], async () => {
        if (!(await db.materials.get(materialId))) return;
        await db.pageText.bulkPut(pages.map((p): PageText => ({ id: `${materialId}:${p.page}`, materialId, page: p.page, text: p.text })));
      });
    },
    /** Pages of this PDF already stored. */
    async pagesFor(materialId: ID): Promise<number[]> {
      return (await db.pageText.where("materialId").equals(materialId).toArray()).map((r) => r.page);
    },
    /** PDFs that still have pages without stored text, oldest first: what the backfill works through. */
    async pending(): Promise<Material[]> {
      const pdfs = (await db.materials.toArray()).filter((m) => m.kind === "pdf" && m.blobRef);
      const out: Material[] = [];
      for (const m of pdfs) {
        const n = await db.pageText.where("materialId").equals(m.id).count();
        if (n < Math.max(1, m.pageCount)) out.push(m);
      }
      return sortBy(out, (m) => m.createdAt);
    },
  };

  // ----------------------------------------------------------------- search
  const search = {
    /** Everything ⌘K searches, in one read (taken when the palette opens, not live). */
    async snapshot() {
      const [subjects, groups, materials, notes, pages] = await Promise.all([
        db.subjects.filter((s) => !s.archived).toArray(),
        db.materialGroups.toArray(),
        db.materials.toArray(),
        db.notes.toArray(),
        db.pageText.filter((p) => p.text !== "").toArray(),
      ]);
      return { subjects, groups, materials, notes, pages };
    },
  };

  // ----------------------------------------------------------------- backup
  const backup = {
    /** Every table except the blob store, by name. */
    tableNames: (): string[] => db.tables.map((t) => t.name).filter((n) => n !== "blobs"),
    /** The Dexie schema version, written into backups so a restore can refuse a newer file. */
    schemaVersion: (): number => db.verno,
    async export(): Promise<{ schema: number; tables: Record<string, unknown[]>; blobs: Array<{ id: string; data: Blob }> }> {
      const tables: Record<string, unknown[]> = {};
      for (const name of backup.tableNames()) tables[name] = await db.table(name).toArray();
      const blobs = await db.blobs.toArray();
      return { schema: db.verno, tables, blobs: blobs.map((b) => ({ id: b.id, data: b.data })) };
    },
    /** What's on this device, for the Backup dialog and the restore preview. */
    async counts() {
      const [subjects, materials, notes, exams, deadlines, slots, blobs] = await Promise.all([
        db.subjects.count(),
        db.materials.count(),
        db.notes.count(),
        db.exams.count(),
        db.deadlines.count(),
        db.timetableSlots.count(),
        db.blobs.toArray(),
      ]);
      const pdfs = blobs.filter((b) => !b.id.startsWith("thumb:") && !b.id.startsWith("trace:"));
      return { subjects, materials, notes, exams, deadlines, slots, pdfBytes: pdfs.reduce((n, b) => n + b.data.size, 0) };
    },
    /**
     * Replace everything on this device with a backup, in one transaction: either the
     * whole backup lands or nothing changes. Unknown tables in the file are ignored.
     */
    async restore(payload: { tables: Record<string, unknown[]>; blobs: Array<{ id: string; data: Blob }> }): Promise<void> {
      const names = new Set(backup.tableNames());
      await db.transaction("rw", db.tables, async () => {
        for (const name of names) {
          await db.table(name).clear();
          const rows = payload.tables[name];
          if (rows?.length) await db.table(name).bulkAdd(rows);
        }
        await db.blobs.clear();
        if (payload.blobs.length) await db.blobs.bulkAdd(payload.blobs.map((b) => ({ id: b.id, data: b.data })));
      });
    },
  };

  return {
    users,
    semesters,
    subjects,
    materialGroups,
    materials,
    notes,
    highlights,
    studySessions,
    slots,
    slotExceptions,
    exams,
    deadlines,
    reminders,
    pageText,
    focusLog,
    search,
    backup,
    /**
     * Subscribe to a query: re-runs whenever the tables it reads change.
     * Returns an observable-like `{ subscribe(next, error) => { unsubscribe } }`.
     * Backed by Dexie's liveQuery here; a Supabase impl would use realtime.
     */
    live<T>(querier: () => Promise<T> | T) {
      return liveQuery(querier);
    },
    /** Remove everything (dev/test only). */
    async wipe(): Promise<void> {
      await Promise.all(db.tables.map((t) => t.clear()));
    },
  };
}

export type Repositories = ReturnType<typeof createRepositories>;
