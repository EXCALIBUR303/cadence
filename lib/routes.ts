/** Route helpers so links stay consistent as Steps 6–7 fill the pages in. */
export const subjectHref = (subjectId: string) => `/subjects/${subjectId}`;
export const studyHref = (subjectId: string, materialId: string) => `/subjects/${subjectId}/study/${materialId}`;
