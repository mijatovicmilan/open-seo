import { entries, keys as reportKeys, sort } from "remeda";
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

// Seenly growth hub, Stores (fork feature, see FORK-CHANGES.md): the four
// App Store Connect analytics reports the Stores screen reads, and how they
// become hub_store_daily and hub_store_territory_daily rows.
//
// Each kind of number has a Standard and a Detailed report. Standard has
// every count by source type and territory. Detailed adds Source Info (the
// referring app or site) and Campaign (the ct token), but Apple withholds
// its rows, or the whole report, while an app has few downloads. So the
// totals come from Standard; Detailed only splits a source type's count
// into its referrers and campaigns, the rest staying under the bare source
// type. A day with no Standard rows falls back to Detailed.
//
// Apple repeats the last few days in every daily file, unchanged or
// restated, so a day is read from the newest file that has it, never
// summed across files. A day no file covers keeps what the hub already
// holds, for each kind of number on its own: a report that is late or
// missing neither blocks nor wipes the other kind.

export const APP_STORE_REPORTS = {
  engagementStandard: "App Store Discovery and Engagement Standard",
  engagementDetailed: "App Store Discovery and Engagement Detailed",
  downloadsStandard: "App Downloads Standard",
  downloadsDetailed: "App Downloads Detailed",
} as const;

export type AppStoreReportId = keyof typeof APP_STORE_REPORTS;
export const APP_STORE_REPORT_IDS = reportKeys(APP_STORE_REPORTS);

type Kind = "engagement" | "downloads";

const KINDS: Record<
  Kind,
  {
    standard: AppStoreReportId;
    detailed: AppStoreReportId;
    metrics: readonly (keyof StoreMetrics)[];
  }
> = {
  /** Impressions and product page views. */
  engagement: {
    standard: "engagementStandard",
    detailed: "engagementDetailed",
    metrics: ["impressions", "pageViews"],
  },
  /** First-time downloads and redownloads. */
  downloads: {
    standard: "downloadsStandard",
    detailed: "downloadsDetailed",
    metrics: ["downloads", "redownloads"],
  },
};

/** One daily report file (an instance): Apple's processing date and the
 *  text of its segments. */
export type AppStoreInstance = { processingDate: string; texts: string[] };

type Line = {
  date: string;
  sourceType: string;
  referrer: string;
  campaign: string;
  territory: string;
  metrics: Partial<StoreMetrics>;
};

function engagementMetric(
  row: Record<string, string>,
): Partial<StoreMetrics> | null {
  const event = (row["Event"] ?? "").trim().toLowerCase();
  const count = countOf(row["Counts"]);
  if (event === "impression") return { impressions: count };
  // As App Store Connect counts them: a product page view (or store sheet)
  // is an impression too, and full-screen media views are not page views.
  if (event === "page view") {
    const page = (row["Page Type"] ?? "").trim().toLowerCase();
    if (page === "media view") return null;
    return { impressions: count, pageViews: count };
  }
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

/** A file's rows from `fromDate` on (tab-separated, with a header row). */
function parse(kind: Kind, tsv: string, fromDate: string): Line[] {
  const lines = tsv.split(/\r?\n/).filter((line) => line.trim() !== "");
  const [headerLine, ...dataLines] = lines;
  if (!headerLine) return [];
  const header = headerLine.replace(/^\uFEFF/, "").split("\t");
  const metricOf = kind === "engagement" ? engagementMetric : downloadMetric;
  const out: Line[] = [];
  for (const line of dataLines) {
    const cells = line.split("\t");
    const row = Object.fromEntries(
      header.map((name, i) => [name.trim(), cells[i] ?? ""]),
    );
    const date = (row["Date"] ?? "").trim().slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date < fromDate) continue;
    const metrics = metricOf(row);
    if (!metrics) continue;
    out.push({
      date,
      sourceType: cleanDimension(row["Source Type"]),
      referrer: cleanDimension(row["Source Info"]),
      campaign: cleanDimension(row["Campaign"]),
      territory: territoryCode(row["Territory"]),
      metrics,
    });
  }
  return out;
}

/** Each day's rows from the newest file that lists the day. */
function latestDays(
  kind: Kind,
  instances: readonly AppStoreInstance[],
  fromDate: string,
): Map<string, Line[]> {
  const days = new Map<string, Line[]>();
  const oldestFirst = sort(instances, (a, b) =>
    a.processingDate.localeCompare(b.processingDate),
  );
  for (const instance of oldestFirst) {
    const fileDays = new Map<string, Line[]>();
    for (const text of instance.texts) {
      for (const line of parse(kind, text, fromDate)) {
        fileDays.set(line.date, [...(fileDays.get(line.date) ?? []), line]);
      }
    }
    for (const [date, lines] of fileDays) days.set(date, lines);
  }
  return days;
}

/** `metrics` cut to `keys`, without the ones it has no value for. */
function only(
  metrics: Partial<StoreMetrics>,
  keys: readonly (keyof StoreMetrics)[],
): Partial<StoreMetrics> {
  const out: Partial<StoreMetrics> = {};
  for (const key of keys) {
    const value = metrics[key];
    if (value !== undefined && value !== null) out[key] = value;
  }
  return out;
}

const isEmpty = (metrics: Partial<StoreMetrics>) =>
  Object.keys(metrics).length === 0;

/** Territories count new users only: redownloads stay out. */
function addTerritory(
  territories: Map<string, StoreTerritoryRow>,
  line: Pick<Line, "date" | "territory" | "metrics">,
): void {
  const { redownloads: _redownloads, ...metrics } = line.metrics;
  if (isEmpty(only(metrics, ["impressions", "pageViews", "downloads"]))) {
    return;
  }
  addToTerritory(territories, line.date, line.territory, metrics);
}

/** A day of Standard rows, split by the Detailed rows that name a referrer
 *  or campaign. Each Detailed count is taken out of its source type's
 *  Standard count, so a download is counted once. */
function addSplitDay(
  rows: Map<string, StoreDailyRow>,
  date: string,
  standard: Line[],
  detailed: Line[],
): void {
  const rest = new Map<string, Partial<StoreMetrics>>();
  for (const line of standard) {
    const sum = rest.get(line.sourceType) ?? {};
    for (const [metric, value] of entries(line.metrics)) {
      sum[metric] = (sum[metric] ?? 0) + (value ?? 0);
    }
    rest.set(line.sourceType, sum);
  }
  for (const line of detailed) {
    if (!line.referrer && !line.campaign) continue;
    const sum = rest.get(line.sourceType);
    if (!sum) continue; // Standard has none of this source type that day.
    const named: Partial<StoreMetrics> = {};
    for (const [metric, value] of entries(line.metrics)) {
      const take = Math.min(value ?? 0, sum[metric] ?? 0);
      if (take <= 0) continue;
      named[metric] = take;
      sum[metric] = (sum[metric] ?? 0) - take;
    }
    if (isEmpty(named)) continue;
    addToRow(
      rows,
      {
        store: "app_store",
        date,
        sourceType: line.sourceType,
        referrer: line.referrer,
        campaign: line.campaign,
      },
      named,
    );
  }
  for (const [sourceType, sum] of rest) {
    const left = Object.fromEntries(
      Object.entries(sum).filter(([, value]) => (value ?? 0) > 0),
    );
    if (isEmpty(left)) continue;
    addToRow(
      rows,
      { store: "app_store", date, sourceType, referrer: "", campaign: "" },
      left,
    );
  }
}

type AppStoreFold = {
  rows: StoreDailyRow[];
  territories: StoreTerritoryRow[];
  /** Reports with no daily file in the window. */
  missing: AppStoreReportId[];
  /** Kinds of numbers neither of whose reports sent a file. */
  waiting: Kind[];
};

/** The App Store's rows from `fromDate` on, from each report's daily files
 *  and what the hub held for those days before (`existing`). */
export function foldAppStoreReports(input: {
  instances: Partial<Record<AppStoreReportId, readonly AppStoreInstance[]>>;
  fromDate: string;
  existing: { rows: StoreDailyRow[]; territories: StoreTerritoryRow[] };
  /** For a historical snapshot emit only missing report kinds for closed days. */
  snapshotBefore?: string;
}): AppStoreFold {
  const { fromDate, existing } = input;
  const rows = new Map<string, StoreDailyRow>();
  const territories = new Map<string, StoreTerritoryRow>();
  const missing = APP_STORE_REPORT_IDS.filter(
    (id) => (input.instances[id] ?? []).length === 0,
  );
  const waiting: Kind[] = [];

  for (const kind of ["engagement", "downloads"] as const) {
    const spec = KINDS[kind];
    const standard = latestDays(
      kind,
      input.instances[spec.standard] ?? [],
      fromDate,
    );
    const detailed = latestDays(
      kind,
      input.instances[spec.detailed] ?? [],
      fromDate,
    );
    if (missing.includes(spec.standard) && missing.includes(spec.detailed)) {
      waiting.push(kind);
    }

    if (input.snapshotBefore) {
      // A day may have downloads but no impressions or vice versa. Leave the
      // entire source split for a recorded kind untouched, even on a retry.
      const covered = new Set(
        [...existing.rows, ...existing.territories]
          .filter((row) => !isEmpty(only(row, spec.metrics)))
          .map((row) => row.date),
      );
      for (const [date, lines] of standard) {
        if (date >= input.snapshotBefore || covered.has(date)) continue;
        addSplitDay(rows, date, lines, detailed.get(date) ?? []);
        for (const line of lines) addTerritory(territories, line);
      }
      continue;
    }

    for (const date of new Set([...standard.keys(), ...detailed.keys()])) {
      const standardLines = standard.get(date);
      const lines = standardLines ?? detailed.get(date) ?? [];
      if (standardLines) {
        addSplitDay(rows, date, standardLines, detailed.get(date) ?? []);
      } else {
        for (const line of lines) {
          addToRow(
            rows,
            {
              store: "app_store",
              date,
              sourceType: line.sourceType,
              referrer: line.referrer,
              campaign: line.campaign,
            },
            line.metrics,
          );
        }
      }
      for (const line of lines) addTerritory(territories, line);
    }

    // Days no file covered keep this kind's numbers from before.
    const covered = (date: string) =>
      date < fromDate || standard.has(date) || detailed.has(date);
    for (const row of existing.rows) {
      const kept = only(row, spec.metrics);
      if (row.store !== "app_store" || covered(row.date) || isEmpty(kept)) {
        continue;
      }
      addToRow(rows, row, kept);
    }
    for (const row of existing.territories) {
      if (covered(row.date)) continue;
      addTerritory(territories, {
        date: row.date,
        territory: row.territory,
        metrics: only(row, spec.metrics),
      });
    }
  }

  return {
    rows: [...rows.values()],
    territories: [...territories.values()],
    missing,
    waiting,
  };
}
