import { describe, expect, it } from "vitest";
import { foldAppStoreReports } from "./appStoreReport";
import type { StoreTerritoryRow } from "../breakdowns/BreakdownsRepository";
import {
  addPlayCountryReport,
  addPlayTrafficReport,
  decodeReportBytes,
} from "./googlePlayReport";
import type { StoreDailyRow } from "./storeRows";

// Rows written with "|" for readability; Apple's files are tab-separated.
const tsv = (...lines: string[]) => lines.join("\n").replaceAll("|", "\t");

const day = (processingDate: string, ...lines: string[]) => ({
  processingDate,
  texts: [tsv(...lines)],
});
const noExisting = { rows: [], territories: [] };
const appStoreRow = (
  row: Partial<StoreDailyRow> & Pick<StoreDailyRow, "date">,
): StoreDailyRow => ({
  store: "app_store",
  sourceType: "",
  referrer: "",
  campaign: "",
  impressions: null,
  pageViews: null,
  downloads: null,
  redownloads: null,
  ...row,
});

describe("App Store reports", () => {
  it("reads a day Apple repeats in later files once, from the newest file", () => {
    const header = "Date|Event|Source Type|Territory|Counts";
    const fold = foldAppStoreReports({
      instances: {
        engagementStandard: [
          day(
            "2026-12-17",
            header,
            "2026-12-15|Impression|App Store search|US|4",
            "2026-12-16|Impression|App Store search|US|7",
          ),
          day(
            "2026-12-18",
            header,
            "2026-12-16|Impression|App Store search|US|9",
            "2026-12-17|Impression|App Store search|US|2",
          ),
        ],
      },
      fromDate: "2026-12-01",
      existing: noExisting,
    });
    expect(fold.rows.map((row) => [row.date, row.impressions])).toEqual([
      ["2026-12-15", 4],
      ["2026-12-16", 9],
      ["2026-12-17", 2],
    ]);
  });

  it("counts page views as App Store Connect does: product pages also as impressions, media views not at all", () => {
    const fold = foldAppStoreReports({
      instances: {
        engagementStandard: [
          day(
            "2026-12-11",
            "Date|Event|Page Type|Source Type|Territory|Counts",
            "2026-12-10|Impression|No page|App Store search|US|10",
            "2026-12-10|Page view|Product page|App Store search|US|3",
            "2026-12-10|Page view|Media view|Unavailable|US|20",
          ),
        ],
      },
      fromDate: "2026-12-01",
      existing: noExisting,
    });
    expect(fold.rows).toEqual([
      appStoreRow({
        date: "2026-12-10",
        sourceType: "App Store search",
        impressions: 13,
        pageViews: 3,
      }),
    ]);
  });

  it("splits Standard downloads by Detailed referrers and campaigns, counting each once", () => {
    const fold = foldAppStoreReports({
      instances: {
        downloadsStandard: [
          day(
            "2026-12-11",
            "Date|Download Type|Source Type|Territory|Counts",
            "2026-12-10|First-time download|Web referrer|US|3",
            "2026-12-10|First-time download|Web referrer|DE|2",
            "2026-12-10|Redownload|Web referrer|US|1",
            "2026-12-10|Auto-update|Web referrer|US|50",
          ),
        ],
        downloadsDetailed: [
          day(
            "2026-12-11",
            "Date|Download Type|Source Type|Source Info|Campaign|Territory|Counts",
            "2026-12-10|First-time download|Web referrer|weightracker.app|blog-post|US|2",
          ),
        ],
      },
      fromDate: "2026-12-01",
      existing: noExisting,
    });
    expect(fold.rows).toEqual([
      appStoreRow({
        date: "2026-12-10",
        sourceType: "Web referrer",
        referrer: "weightracker.app",
        campaign: "blog-post",
        downloads: 2,
      }),
      appStoreRow({
        date: "2026-12-10",
        sourceType: "Web referrer",
        downloads: 3,
        redownloads: 1,
      }),
    ]);
    expect(
      fold.territories.map((row) => [row.territory, row.downloads]),
    ).toEqual([
      ["US", 3],
      ["DE", 2],
    ]);
    expect(fold.missing).toEqual(["engagementStandard", "engagementDetailed"]);
  });

  it("keeps the hub's downloads when only the engagement reports arrive", () => {
    const fold = foldAppStoreReports({
      instances: {
        engagementStandard: [
          day(
            "2026-12-11",
            "Date|Event|Source Type|Territory|Counts",
            "2026-12-10|Page view|App Store search|US|6",
          ),
        ],
      },
      fromDate: "2026-12-01",
      existing: {
        rows: [
          appStoreRow({
            date: "2026-12-10",
            sourceType: "App Store search",
            pageViews: 1,
            downloads: 4,
          }),
        ],
        territories: [],
      },
    });
    expect(fold.rows).toEqual([
      appStoreRow({
        date: "2026-12-10",
        sourceType: "App Store search",
        impressions: 6,
        pageViews: 6,
        downloads: 4,
      }),
    ]);
    expect(fold.waiting).toEqual(["downloads"]);
  });
});

describe("Google Play store performance", () => {
  it("reads the UTF-16 file and sums search terms into their source", () => {
    const csv = [
      "Date,Package name,Traffic source,Search term,UTM source,UTM campaign,Store listing acquisitions,Store listing visitors,Store listing conversion rate",
      '2026-12-10,app.weightracker,Google Play search,"weight, tracker",,,3,10,30%',
      "2026-12-10,app.weightracker,Google Play search,scale,,,1,5,20%",
      "2026-12-10,app.weightracker,Third-party referrals,,weightracker.app,blog-post,2,4,50%",
    ].join("\r\n");
    const bytes = new Uint8Array(2 + csv.length * 2);
    bytes.set([0xff, 0xfe]);
    for (let i = 0; i < csv.length; i++) bytes[2 + i * 2] = csv.charCodeAt(i);

    const rows = new Map<string, StoreDailyRow>();
    addPlayTrafficReport(rows, decodeReportBytes(bytes));

    expect(
      [...rows.values()].map((row) => [
        row.sourceType,
        row.referrer,
        row.campaign,
        row.pageViews,
        row.downloads,
      ]),
    ).toEqual([
      ["Google Play search", "", "", 15, 4],
      ["Third-party referrals", "weightracker.app", "blog-post", 4, 2],
    ]);
  });
});

describe("Google Play store performance by country", () => {
  it("sums visitors and acquisitions per day and country", () => {
    const csv = [
      "Date,Package name,Country / region,Store listing acquisitions,Store listing visitors,Store listing conversion rate",
      "2026-12-10,app.weightracker,RS,3,10,30%",
      "2026-12-10,app.weightracker,DE,1,8,12.5%",
      "2026-12-11,app.weightracker,RS,0,2,0%",
      "2026-12-11,app.weightracker,Unknown,1,1,100%",
    ].join("\r\n");

    const territories = new Map<string, StoreTerritoryRow>();
    addPlayCountryReport(territories, csv);

    expect(
      [...territories.values()].map((row) => [
        row.date,
        row.territory,
        row.pageViews,
        row.downloads,
      ]),
    ).toEqual([
      ["2026-12-10", "RS", 10, 3],
      ["2026-12-10", "DE", 8, 1],
      ["2026-12-11", "RS", 2, 0],
      ["2026-12-11", "", 1, 1],
    ]);
  });
});
