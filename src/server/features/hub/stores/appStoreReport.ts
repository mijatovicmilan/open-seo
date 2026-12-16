import type { StoreTerritoryRow } from "../breakdowns/BreakdownsRepository";
import {
  addToRow,
  addToTerritory,
  cleanDimension,
  countOf,
  territoryCode,
  type StoreDailyRow,
  type StoreMetrics,
} from "./storeRows";

// Seenly growth hub, Stores (fork feature, see FORK-CHANGES.md): the two
// App Store Connect analytics reports the Stores screen reads, and how a
// row of each becomes a hub_store_daily metric. Apple's detailed reports
// are tab-separated with a header row; they add Source Info (the app or
// web referrer) and Campaign (the ct token) to the standard ones. Each row
// is summed twice: by source and campaign (Territory folded away) into
// hub_store_daily, and by Territory into hub_store_territory_daily.

export const APP_STORE_REPORTS = {
  /** Impressions and product page views. */
  engagement: "App Store Discovery and Engagement Detailed",
  /** First-time downloads and redownloads. */
  downloads: "App Downloads Detailed",
} as const;

export type AppStoreReportKind = keyof typeof APP_STORE_REPORTS;
export const APP_STORE_REPORT_KINDS: readonly AppStoreReportKind[] = [
  "engagement",
  "downloads",
];

function engagementMetric(
  row: Record<string, string>,
): Partial<StoreMetrics> | null {
  const event = (row["Event"] ?? "").trim().toLowerCase();
  const count = countOf(row["Counts"]);
  if (event === "impression") return { impressions: count };
  if (event === "page view") return { pageViews: count };
  return null; // Taps: the downloads report counts what they led to.
}

function downloadMetric(
  row: Record<string, string>,
): Partial<StoreMetrics> | null {
  const type = (row["Download Type"] ?? "").trim().toLowerCase();
  const count = countOf(row["Counts"]);
  if (type === "first-time download") return { downloads: count };
  if (type === "redownload") return { redownloads: count };
  return null; // Updates and restores are not new users.
}

/** Folds one report file into `rows` and `territories`, keeping days from
 *  `fromDate` on. */
export function addAppStoreReport(
  rows: Map<string, StoreDailyRow>,
  territories: Map<string, StoreTerritoryRow>,
  kind: AppStoreReportKind,
  tsv: string,
  fromDate: string,
): void {
  const lines = tsv.split(/\r?\n/).filter((line) => line.trim() !== "");
  const [headerLine, ...dataLines] = lines;
  if (!headerLine) return;
  const header = headerLine.replace(/^﻿/, "").split("\t");
  const metricOf = kind === "engagement" ? engagementMetric : downloadMetric;
  for (const line of dataLines) {
    const cells = line.split("\t");
    const row = Object.fromEntries(
      header.map((name, i) => [name.trim(), cells[i] ?? ""]),
    );
    const date = (row["Date"] ?? "").trim().slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date < fromDate) continue;
    const metrics = metricOf(row);
    if (!metrics) continue;
    addToRow(
      rows,
      {
        store: "app_store",
        date,
        sourceType: cleanDimension(row["Source Type"]),
        referrer: cleanDimension(row["Source Info"]),
        campaign: cleanDimension(row["Campaign"]),
      },
      metrics,
    );
    if (metrics.redownloads === undefined) {
      addToTerritory(
        territories,
        date,
        territoryCode(row["Territory"]),
        metrics,
      );
    }
  }
}
