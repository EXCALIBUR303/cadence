/**
 * The only source of every number a chart shows (docs/v3/ARCHITECTURE.md §4.1). Pure functions of
 * rows that already exist in the local database; an empty series stays empty, so the screens can
 * say what will fill it instead of drawing zeros.
 */
export { ACTIVE_MINUTES, consistency, type Consistency, type GridDay } from "./consistency";
export { deadlineLoad, type DayLoad, type DeadlineLoad } from "./deadlines";
export { focusBlocks, studyTotalMs, weeklyActivity, type DayActivity, type DayFocus } from "./activity";
export { examReadiness, type ExamReadiness, type ExamUnitReadiness } from "./readiness";
export { ratio, revisionProgress, type RevisionProgress, type SubjectProgress, type Tally, type UnitProgress } from "./revision";
export { semesterProgress, type SemesterProgress } from "./semester";
export { SESSION_CAP_MS, dayKey, lastDays, sessionMs } from "./time";
export { activitySummary, consistencySummary, deadlineSummary, examReadinessSummary, semesterSummary, subjectProgressSummary, unitSummary } from "./summary";
