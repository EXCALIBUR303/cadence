/** Route helpers so links stay consistent as Steps 6–7 fill the pages in. */
export const subjectHref = (subjectId: string) => `/subjects/${subjectId}`;
export const studyHref = (subjectId: string, materialId: string) => `/subjects/${subjectId}/study/${materialId}`;
/** The subject's own notes: one free document per subject (PLAN_V2 §3.4). */
export const subjectNotesHref = (subjectId: string) => `/subjects/${subjectId}/notes`;

/** Same name on a subject's Today row, its Subjects grid card and its page header: React morphs one into the next. */
export const subjectTransitionName = (id: string) => `subject-${id}`;
/** A unit's anchor on the subject page (the Register's unit chips link here). */
export const unitAnchor = (groupId: string) => `unit-${groupId}`;
/** Inside that morph, the subject's chip and its title fly on their own (PLAN_V2_MOTION §3). */
export const subjectChipName = (id: string) => `subject-${id}-chip`;
export const subjectTitleName = (id: string) => `subject-${id}-title`;
/** A PDF hit in ⌘K: its title flies into Study's top bar, where the same name sits (PLAN_V2_MOTION §4). */
export const studyTitleName = (materialId: string) => `study-${materialId}-title`;
/** The landing page's hero dial and onboarding's wordmark: "Start your semester" morphs one into the other. */
export const BRAND_MARK = "brand-mark";

/** The Progress page and its sections (built in V3 task 11); Today's tiles link into it. */
export const progressHref = (section?: "activity" | "units") => (section ? `/progress#${section}` : "/progress");
