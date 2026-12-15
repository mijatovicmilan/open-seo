import { describe, expect, it } from "vitest";
import { addAppStoreReport } from "./appStoreReport";
import { addPlayTrafficReport, decodeReportBytes } from "./googlePlayReport";
import type { StoreDailyRow } from "./storeRows";

// Rows written with "|" for readability; Apple's files are tab-separated.
const tsv = (...lines: string[]) => lines.join("\n").replaceAll("|", "\t");

describe("App Store reports", () => {
  it("sums impressions, page views and new downloads per day, source and campaign", () => {
    const rows = new Map<string, StoreDailyRow>();
    addAppStoreReport(
      rows,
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
      "downloads",
      tsv(
        "Date|Download Type|Source Type|Source Info|Campaign|Counts",
        "2026-12-10|First-time download|Web referrer|weightracker.app|blog-post|2",
        "2026-12-10|Redownload|Web referrer|weightracker.app|blog-post|1",
        "2026-12-10|Auto-update|Web referrer|weightracker.app|blog-post|50",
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
