// Seenly growth hub (fork feature, see FORK-CHANGES.md): small helpers
// every hub repository needs.

// D1 allows 100 bound parameters per statement.
const D1_MAX_PARAMS = 100;

/** Splits rows so one multi-row INSERT of `columns` columns stays under
 *  D1's parameter limit. Run the chunks in one runBatch. */
export function chunkForInsert<T>(rows: readonly T[], columns: number): T[][] {
  const size = Math.max(1, Math.floor((D1_MAX_PARAMS - 1) / columns));
  const out: T[][] = [];
  for (let i = 0; i < rows.length; i += size) out.push(rows.slice(i, i + size));
  return out;
}

/** "2026-12-15" for a Date, in UTC. */
export function utcDay(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/** The UTC day `days` before `date` ("2026-12-12" for 3 before the 15th). */
export function utcDaysBefore(date: Date, days: number): string {
  return utcDay(new Date(date.getTime() - days * 86_400_000));
}

/** The day `days` after `day` (negative for before), both YYYY-MM-DD. */
export function addDays(day: string, days: number): string {
  return utcDay(new Date(Date.parse(`${day}T00:00:00Z`) + days * 86_400_000));
}

/** The last Search Console day the hub counts: the newest stored day, cut
 *  at Google's newest final day (three days ago before the first sync), as
 *  Search Insights does. Flow, Discovery and the breakdowns all end here,
 *  so their search numbers agree. */
export function settledSearchEnd(
  newest: string | null,
  settledThrough: string | null | undefined,
  now: Date,
): string | null {
  if (!newest) return null;
  const cut = settledThrough ?? addDays(utcDay(now), -3);
  return newest < cut ? newest : cut;
}
