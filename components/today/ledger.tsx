"use client";

import type { DeadlineRow, RailExam } from "@/lib/today/model";
import { DeadlineList } from "./deadline-list";
import { ExamRail } from "./exam-rail";

/**
 * The Ledger: exams and deadlines kept in one sheet of paper, two sections divided by
 * a hairline rule: what's coming, and what's due. (One panel instead of two stacked
 * cards: the page reads as a document, not a dashboard of widgets.)
 */
export function Ledger({
  exams,
  hasAnyExam,
  deadlines,
  overdue,
  now,
  onComplete,
  onUndo,
}: {
  exams: RailExam[];
  hasAnyExam: boolean;
  deadlines: DeadlineRow[];
  overdue: DeadlineRow[];
  now: number;
  onComplete: (id: string) => void;
  onUndo: (id: string) => void;
}) {
  return (
    <aside aria-label="Exams and deadlines" className="flex flex-col divide-y divide-border rounded-panel border border-border bg-surface-1 shadow-elev-2">
      <div className="p-4 sm:p-5">
        <ExamRail exams={exams} now={now} hasAny={hasAnyExam} />
      </div>
      <div className="p-4 sm:p-5">
        <DeadlineList deadlines={deadlines} overdue={overdue} now={now} onComplete={onComplete} onUndo={onUndo} />
      </div>
    </aside>
  );
}
