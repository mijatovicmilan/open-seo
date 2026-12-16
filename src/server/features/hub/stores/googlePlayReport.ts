import Papa from "papaparse";
import {
  addToRow,
  cleanDimension,
  countOf,
  type StoreDailyRow,
} from "./storeRows";

// Seenly growth hub, Stores (fork feature, see FORK-CHANGES.md): Google
// Play's monthly store performance export by traffic source
// (stats/store_performance/store_performance_<package>_<yyyyMM>_traffic_source.csv).
// Columns: Date, Package name, Traffic source, Search term, UTM source, UTM
// campaign, Store listing acquisitions, Store listing visitors, Store
// listing conversion rate. Play writes these files as UTF-16.

/** The file's text: UTF-16 (either byte order, by its BOM) or UTF-8. */
export function decodeReportBytes(bytes: Uint8Array): string {
  const le = bytes[0] === 0xff && bytes[1] === 0xfe;
  const be = bytes[0] === 0xfe && bytes[1] === 0xff;
  if (!le && !be) return new TextDecoder().decode(bytes).replace(/^﻿/, "");
  let out = "";
  const units: number[] = [];
  for (let i = 2; i + 1 < bytes.length; i += 2) {
    const a = bytes[i] ?? 0;
    const b = bytes[i + 1] ?? 0;
    units.push(le ? a | (b << 8) : (a << 8) | b);
    if (units.length === 8192) {
      out += String.fromCharCode(...units);
      units.length = 0;
    }
  }
  return out + String.fromCharCode(...units);
}

/** Folds one monthly traffic-source file into `rows`. Search terms are
 *  summed into their traffic source. */
export function addPlayTrafficReport(
  rows: Map<string, StoreDailyRow>,
  csv: string,
): void {
  const parsed = Papa.parse<Record<string, string>>(csv, {
    header: true,
    skipEmptyLines: true,
    transformHeader: (name) => name.trim().toLowerCase(),
  });
  for (const row of parsed.data) {
    const date = (row["date"] ?? "").trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) continue;
    addToRow(
      rows,
      {
        store: "google_play",
        date,
        sourceType: cleanDimension(row["traffic source"]),
        referrer: cleanDimension(row["utm source"]),
        campaign: cleanDimension(row["utm campaign"]),
      },
      {
        pageViews: countOf(row["store listing visitors"]),
        downloads: countOf(row["store listing acquisitions"]),
      },
    );
  }
}

/** "store_performance_<package>_202612_traffic_source.csv" → "202612". */
export function reportMonth(name: string, packageName: string): string | null {
  const prefix = `stats/store_performance/store_performance_${packageName}_`;
  if (!name.startsWith(prefix)) return null;
  const match = /^(\d{6})_traffic_source\.csv$/.exec(name.slice(prefix.length));
  return match?.[1] ?? null;
}
