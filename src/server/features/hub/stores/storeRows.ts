import type { HUB_STORES } from "@/shared/hubEnums";

// Seenly growth hub, Stores (fork feature, see FORK-CHANGES.md): one
// hub_store_daily row before it gets its project id, and the sum that folds
// a report's finer rows (territory, device, search term) into it.

export type StoreId = (typeof HUB_STORES)[number];

export type StoreMetrics = {
  impressions: number | null;
  pageViews: number | null;
  downloads: number | null;
  redownloads: number | null;
};

export type StoreDailyRow = StoreMetrics & {
  store: StoreId;
  date: string;
  sourceType: string;
  referrer: string;
  campaign: string;
};

export const STORE_METRIC_KEYS = [
  "impressions",
  "pageViews",
  "downloads",
  "redownloads",
] as const;

/** Adds `metrics` to the row of the same day, source and campaign. A metric
 *  stays null until some row reports it. */
export function addToRow(
  rows: Map<string, StoreDailyRow>,
  key: Omit<StoreDailyRow, keyof StoreMetrics>,
  metrics: Partial<StoreMetrics>,
): void {
  const id = [key.date, key.sourceType, key.referrer, key.campaign].join("\t");
  const row = rows.get(id) ?? {
    ...key,
    impressions: null,
    pageViews: null,
    downloads: null,
    redownloads: null,
  };
  for (const metric of STORE_METRIC_KEYS) {
    const value = metrics[metric];
    if (value === undefined || value === null) continue;
    row[metric] = (row[metric] ?? 0) + value;
  }
  rows.set(id, row);
}

/** Stores leave an empty cell, "null" or "-" where they have no value. */
export function cleanDimension(value: string | undefined): string {
  const text = (value ?? "").trim();
  return /^(null|none|-|n\/a)$/i.test(text) ? "" : text;
}

export function countOf(value: string | undefined): number {
  const n = Number((value ?? "").replace(/,/g, "").trim());
  return Number.isFinite(n) ? Math.round(n) : 0;
}

export function newestDate(rows: Iterable<StoreDailyRow>): string | null {
  let newest: string | null = null;
  for (const row of rows) if (!newest || row.date > newest) newest = row.date;
  return newest;
}
