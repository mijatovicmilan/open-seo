import { describe, expect, it } from "vitest";
import { addAppStoreReport } from "./appStoreReport";
import type { StoreTerritoryRow } from "../breakdowns/BreakdownsRepository";
import {
  addPlayCountryReport,
  addPlayTrafficReport,
  decodeReportBytes,
} from "./googlePlayReport";
import type { StoreDailyRow } from "./storeRows";

// Rows written with "|" for readability; Apple's files are tab-separated.
const tsv = (...lines: string[]) => lines.join("\n").replaceAll("|", "\t");

describe("App Store reports", () => {
  it("sums impressions, page views and new downloads per day and source, and per day and territory", () => {
    const rows = new Map<string, StoreDailyRow>();
    const territories = new Map<string, StoreTerritoryRow>();
    addAppStoreReport(
      rows,
      territories,
      "engagement",
      tsv(
        "Date|Event|Source Type|Source Info|Campaign|Territory|Counts",
        "2026-12-10|Impression|Web referrer|weightracker.app|blog-post|US|10",
        "2026-12-10|Impression|Web referrer|weightracker.app|blog-post|DE|5",
        "2026-12-10|Page view|Web referrer|weightracker.app|blog-post|US|4",
        "2026-12-10|Tap|Web referrer|weightracker.app|blog-post|US|3",
        "2026-12-10|Page view|App Store search|null||US|7",
        "2026-12-01|Page view|App Store search|||US|99",
      ),
      "2026-12-05",
    );
    addAppStoreReport(
      rows,
      territories,
      "downloads",
      tsv(
        "Date|Download Type|Source Type|Source Info|Campaign|Territory|Counts",
        "2026-12-10|First-time download|Web referrer|weightracker.app|blog-post|US|2",
        "2026-12-10|Redownload|Web referrer|weightracker.app|blog-post|US|1",
        "2026-12-10|Auto-update|Web referrer|weightracker.app|blog-post|US|50",
      ),
      "2026-12-05",
    );

    expect([...rows.values()]).toEqual([
      {
        store: "app_store",
        date: "2026-12-10",
        sourceType: "Web referrer",
        referrer: "weightracker.app",
        campaign: "blog-post",
        impressions: 15,
        pageViews: 4,
        downloads: 2,
        redownloads: 1,
      },
      {
        store: "app_store",
        date: "2026-12-10",
        sourceType: "App Store search",
        referrer: "",
        campaign: "",
        impressions: null,
        pageViews: 7,
        downloads: null,
        redownloads: null,
      },
    ]);
    expect([...territories.values()]).toEqual([
      {
        date: "2026-12-10",
        territory: "US",
        impressions: 10,
        pageViews: 11,
        downloads: 2,
      },
      {
        date: "2026-12-10",
        territory: "DE",
        impressions: 5,
        pageViews: null,
        downloads: null,
      },
    ]);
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
