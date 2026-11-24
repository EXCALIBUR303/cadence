/**
 * Cadence data model — blueprint §E2.
 *
 * Conventions
 *  - ids are UUID strings
 *  - calendar dates are local `YYYY-MM-DD` strings (ISODate), clock times `HH:mm` (HHmm)
 *  - instants (startsAt, dueAt, createdAt, ...) are epoch milliseconds
 *  - subject colours are token keys ("subject-3"), never hex
 */

export type ID = string;
export type ISODate = string;
export type HHmm = string;
export type EpochMs = number;

export type FieldId =
  | "engineering"
  | "architecture"
  | "design"
  | "sciences"
  | "commerce"
  | "medicine"
  | "law"
  | "arts"
  | "other";

export type AccentKey = "iris" | "terracotta" | "rose" | "teal";
export type ThemePref = "dark" | "light" | "system";
export type SubjectColor =
  | "subject-1" | "subject-2" | "subject-3" | "subject-4" | "subject-5"
  | "subject-6" | "subject-7" | "subject-8" | "subject-9" | "subject-10";

export interface User {
  id: ID;
  name: string;
  field: FieldId;
  /** discipline id within the field, or null for "keep it broad" */
  discipline: string | null;
  degree?: string;
  year: number;
  semester: number;
  institution?: string;
  accent: AccentKey;
  theme: ThemePref;
  reducedMotion: boolean;
  createdAt: EpochMs;
}

export type WeekRotation = "none" | "AB";
export type WeekType = "A" | "B";

export interface Semester {
  id: ID;
  userId: ID;
  label: string;
  startDate: ISODate;
  endDate: ISODate;
  weekRotation: WeekRotation;
  /** Which type the Monday-week containing startDate is. Ignored when rotation is "none". */
  firstWeekType: WeekType;
  holidays: ISODate[];
}

export interface Subject {
  id: ID;
  semesterId: ID;
  name: string;
  code?: string;
  color: SubjectColor;
  glyph: string;
  order: number;
  credits?: number;
  faculty?: string;
  /** Short names learned from timetable labels ("dsa", "dsal"); normalised, lower-case. */
  aliases?: string[];
  archived: boolean;
  createdAt: EpochMs;
  updatedAt: EpochMs;
}

export interface MaterialGroup {
  id: ID;
  subjectId: ID;
  name: string;
  order: number;
}

export type MaterialKind = "pdf" | "link" | "note";
export type RevisionState = "none" | "in_progress" | "revised";

export interface Material {
  id: ID;
  subjectId: ID;
  groupId?: ID;
  title: string;
  kind: MaterialKind;
  /** key into the `blobs` table (pdf), or a URL (link) */
  blobRef?: string;
  pageCount: number;
  sizeBytes: number;
  lastPage: number;
  revisionState: RevisionState;
  order: number;
  createdAt: EpochMs;
  updatedAt: EpochMs;
}

export interface BlobRecord {
  id: ID;
  data: Blob;
}

export interface Note {
  id: ID;
  subjectId: ID;
  /** null/undefined = free subject notes */
  materialId?: ID;
  /** Tiptap JSON document */
  doc: unknown;
  updatedAt: EpochMs;
}

/**
 * The text of one PDF page, for ⌘K (schema v2). Derived from the PDF itself, so it can always
 * be rebuilt: written when a PDF is added, backfilled in idle time for PDFs added before v2 or
 * restored from a v1 backup. A page with no text (a scan) is stored empty, so "every page has
 * a row" means the PDF is done.
 */
export interface PageText {
  /** `${materialId}:${page}` */
  id: string;
  materialId: ID;
  /** 1-based */
  page: number;
  /** the page's words in reading order, spaces collapsed, line-end hyphens joined */
  text: string;
}

export interface HighlightRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Highlight {
  id: ID;
  materialId: ID;
  page: number;
  /** PDF-space coordinates */
  rects: HighlightRect[];
  color: string;
  text: string;
  noteBlockId?: string;
}

export interface StudySession {
  id: ID;
  materialId: ID;
  startedAt: EpochMs;
  endedAt?: EpochMs;
  pagesViewed: number[];
  focusBlocks: number;
}

/**
 * One focus block, finished or stopped early (schema v3). Written from Study and from /focus; the
 * Progress charts count the completed ones. `StudySession.focusBlocks` keeps being written as before.
 */
export interface FocusLogEntry {
  id: ID;
  startedAt: EpochMs;
  endedAt: EpochMs;
  /** whole minutes actually focused (a stopped block counts what it ran) */
  minutes: number;
  subjectId?: ID;
  materialId?: ID;
  /** false when stopped early */
  completed: boolean;
}

export type SlotKind = "lecture" | "lab" | "tutorial" | "studio" | "other";
export type WeekFilter = "all" | "A" | "B";

export interface TimetableSlot {
  id: ID;
  semesterId: ID;
  subjectId: ID;
  /** 0 = Sunday ... 6 = Saturday (JS getDay) */
  dayOfWeek: number;
  start: HHmm;
  end: HHmm;
  kind: SlotKind;
  room?: string;
  faculty?: string;
  weekFilter: WeekFilter;
  batch?: string;
}

export type ExceptionType = "cancelled" | "moved" | "extra";

export interface SlotException {
  id: ID;
  slotId: ID;
  date: ISODate;
  type: ExceptionType;
  newStart?: HHmm;
  newEnd?: HHmm;
  room?: string;
}

export type ExamKind = "midterm" | "final" | "quiz" | "viva" | "jury" | "practical";
export type ExamStatus = "upcoming" | "done" | "archived";

export interface Exam {
  id: ID;
  subjectId: ID;
  title: string;
  kind: ExamKind;
  startsAt: EpochMs;
  durationMin?: number;
  venue?: string;
  /** material groups (units) that are in the syllabus; drives the coverage ring */
  syllabusGroupIds: ID[];
  status: ExamStatus;
}

export type DeadlineKind = "assignment" | "submission" | "lab_record" | "project" | "other";

export interface Deadline {
  id: ID;
  subjectId?: ID;
  title: string;
  kind: DeadlineKind;
  dueAt: EpochMs;
  done: boolean;
  doneAt?: EpochMs;
  notes?: string;
}

export type ReminderSourceType = "slot" | "exam" | "deadline" | "custom";
export type ReminderChannel = "in_app" | "system";

export interface Reminder {
  id: ID;
  sourceType: ReminderSourceType;
  /** slot id (all occurrences), exam id, deadline id; for "custom" the reminder's own id */
  sourceId: ID;
  /** minutes before the target; [] disables reminders for this source */
  offsetsMin: number[];
  channel: ReminderChannel;
  snoozedUntil?: EpochMs;
  /** custom alarms only */
  title?: string;
  at?: EpochMs;
}
