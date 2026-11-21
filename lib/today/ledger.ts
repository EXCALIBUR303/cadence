import type { DeadlineRow } from "./model";

export const LEDGER_FILTERS = ["All", "Overdue", "This week"] as const;
export type LedgerFilter = (typeof LEDGER_FILTERS)[number];

/** "This week" reaches this far ahead of now. */
export const LEDGER_WEEK_DAYS = 7;
const DAY = 86_400_000;

export interface LedgerRow extends DeadlineRow {
  /** past its due time */
  late: boolean;
}

/** Overdue first (oldest first), then by due time: what the ledger lists, in order. */
export function ledgerRows(deadlines: DeadlineRow[], overdue: DeadlineRow[]): LedgerRow[] {
  return [
    ...[...overdue].sort((a, b) => a.at - b.at).map((r) => ({ ...r, late: true })),
    ...[...deadlines].sort((a, b) => a.at - b.at).map((r) => ({ ...r, late: false })),
  ];
}

/** Which rows a filter keeps. "This week" = not yet overdue and due within the next 7 days. */
export function applyLedgerFilter(rows: LedgerRow[], filter: LedgerFilter, now: number): LedgerRow[] {
  if (filter === "Overdue") return rows.filter((r) => r.late);
  if (filter === "This week") return rows.filter((r) => !r.late && r.at <= now + LEDGER_WEEK_DAYS * DAY);
  return rows;
}

/** The count shown on each filter, always computed from every row (never from the filtered list). */
export function ledgerCounts(rows: LedgerRow[], now: number): Record<LedgerFilter, number> {
  return {
    All: rows.length,
    Overdue: applyLedgerFilter(rows, "Overdue", now).length,
    "This week": applyLedgerFilter(rows, "This week", now).length,
  };
}
