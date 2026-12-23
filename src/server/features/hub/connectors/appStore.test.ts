import { readFileSync } from "node:fs";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { drizzle } from "drizzle-orm/sqlite-proxy";
import { db } from "@/db";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BreakdownsRepository } from "../breakdowns/BreakdownsRepository";
import * as apple from "../stores/appStoreClient";
import { APP_STORE_REPORTS } from "../stores/appStoreReport";
import { StoresRepository } from "../stores/StoresRepository";
import { appStoreConnector } from "./appStore";

vi.mock("../stores/appStoreClient", () => ({
  appStoreKey: vi.fn(),
  appStoreToken: vi.fn(),
  listReportRequests: vi.fn(),
  listReports: vi.fn(),
  listDailyInstances: vi.fn(),
  downloadInstance: vi.fn(),
  createOngoingRequest: vi.fn(),
}));
// Run the real source and territory queries on the fork's SQLite schema.
let sqlite: DatabaseSync;
vi.mock("cloudflare:workers", () => ({ env: {} }));
vi.mock("@/db", () => ({
  db: drizzle(async (query, params: SQLInputValue[], method) => {
    const statement = sqlite.prepare(query);
    if (method === "run") {
      statement.run(...params);
      return { rows: [] };
    }
    return { rows: statement.all(...params).map((row) => Object.values(row)) };
  }),
}));
vi.mock("@/db/runBatch", () => ({
  runBatch: async (build: (tx: typeof db) => readonly Promise<unknown>[]) => {
    for (const statement of build(db)) await statement;
  },
}));

const range = { start: "2026-12-01", end: "2026-12-23" };
const read = () => StoresRepository.listRange("p", range.start, range.end);
const regions = () =>
  BreakdownsRepository.listStoreTerritories("p", "app_store", range);

const run = (
  trigger: "manual" | "schedule" = "manual",
  snapshotId = "history",
) =>
  appStoreConnector.run({
    project: { id: "p", organizationId: "o", name: "App", domain: null },
    config: appStoreConnector.config?.schema.parse({
      appId: "123",
      snapshotId,
    }),
    secret: null,
    state: null,
    saveState: vi.fn(),
    now: new Date("2026-12-23T12:00:00Z"),
    trigger,
    dryOutbound: false,
  });

const requests = [
  { id: "history", attributes: { accessType: "ONE_TIME_SNAPSHOT" } },
  { id: "daily", attributes: { accessType: "ONGOING" } },
];
const reports: Record<string, string> = {
  downloadsStandard:
    "Date|Download Type|Territory|Counts\n2026-12-04|First-time download|US|3\n2026-12-20|First-time download|US|6",
  downloadsDetailed:
    "Date|Download Type|Campaign|Territory|Counts\n2026-12-04|First-time download|best-free-weight-tracking-apps|US|2",
  engagementStandard:
    "Date|Event|Territory|Counts\n2026-12-04|Impression|US|10",
};

beforeEach(() => {
  vi.mocked(apple.appStoreToken).mockResolvedValue("token");
  vi.mocked(apple.listReportRequests).mockResolvedValue(requests);
  vi.mocked(apple.listReports).mockResolvedValue(
    Object.entries(APP_STORE_REPORTS).map(([id, name]) => ({
      id,
      attributes: { name },
    })),
  );
  vi.mocked(apple.listDailyInstances).mockImplementation(async (_, id) =>
    reports[id] ? [{ id, attributes: { processingDate: "2026-12-22" } }] : [],
  );
  vi.mocked(apple.downloadInstance).mockImplementation(async (_, id) => [
    reports[id].replaceAll("|", "\t"),
  ]);
  sqlite = new DatabaseSync(":memory:");
  sqlite.exec(
    "CREATE TABLE projects (id text PRIMARY KEY); INSERT INTO projects VALUES ('p')",
  );
  for (const migration of [
    "0092_fork_growth_hub",
    "0093_fork_hub_breakdowns",
  ]) {
    sqlite.exec(readFileSync(`drizzle/sqlite/${migration}.sql`, "utf8"));
  }
});
afterEach(() => sqlite.close());

describe("App Store history", () => {
  it("keeps existing totals, campaign splits and territories across retries", async () => {
    sqlite.exec(
      "INSERT INTO hub_store_daily VALUES ('p','app_store','2026-12-20','Search','','',NULL,NULL,9,NULL)",
    );
    const result = await run();
    expect(result.dataThrough).toBe("2026-12-20");
    expect((await run()).rowsWritten).toBe(0);
    const rows = await read();
    expect(rows.map((r) => [r.date, r.campaign, r.downloads])).toEqual(
      expect.arrayContaining([
        ["2026-12-04", "best-free-weight-tracking-apps", 2],
        ["2026-12-04", "", 1],
        ["2026-12-20", "", 9],
      ]),
    );
    expect(rows).toHaveLength(3);
    expect(await regions()).toEqual([
      {
        date: "2026-12-04",
        territory: "US",
        impressions: 10,
        pageViews: null,
        downloads: 3,
      },
    ]);
  });

  it("fills a missing report kind without re-splitting existing downloads", async () => {
    sqlite.exec(`
      INSERT INTO hub_store_daily VALUES ('p','app_store','2026-12-04','','','',NULL,NULL,5,NULL);
      INSERT INTO hub_store_territory_daily VALUES ('p','app_store','2026-12-04','US',NULL,NULL,5);
    `);
    await run();
    expect(
      (await read()).filter((row) => row.date === "2026-12-04"),
    ).toMatchObject([{ impressions: 10, downloads: 5, campaign: "" }]);
    expect(
      (await regions()).filter((row) => row.date === "2026-12-04"),
    ).toMatchObject([{ territory: "US", impressions: 10, downloads: 5 }]);
  });

  it("does not commit a snapshot that still has empty Standard files", async () => {
    vi.mocked(apple.downloadInstance).mockResolvedValueOnce([]);
    await expect(run()).rejects.toThrow(/Standard reports/);
    expect(await read()).toEqual([]);
  });

  it("refuses a request outside this app without creating any request", async () => {
    vi.mocked(apple.listReportRequests).mockResolvedValueOnce([]);
    await expect(run()).rejects.toThrow(/snapshot/i);
    expect(apple.createOngoingRequest).not.toHaveBeenCalled();
    expect(apple.listReports).not.toHaveBeenCalled();
  });

  it("rejects an ongoing ID in snapshot mode", async () => {
    await expect(run("manual", "daily")).rejects.toThrow(/snapshot/i);
  });

  it("keeps scheduled refreshes on the ongoing request and the daily window", async () => {
    const result = await run("schedule");
    expect(apple.listReports).toHaveBeenCalledWith(expect.anything(), "daily");
    expect(result.rowsWritten).toBe(1);
    expect(await read()).toMatchObject([{ date: "2026-12-20", downloads: 6 }]);
  });
});
