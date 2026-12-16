import { sort } from "remeda";
import { z } from "zod";
import {
  bucketName,
  downloadObject,
  listObjects,
  serviceAccount,
  storageToken,
} from "../stores/googlePlayClient";
import {
  BreakdownsRepository,
  type StoreTerritoryRow,
} from "../breakdowns/BreakdownsRepository";
import {
  addPlayCountryReport,
  addPlayTrafficReport,
  decodeReportBytes,
  reportFile,
} from "../stores/googlePlayReport";
import { newestDate, type StoreDailyRow } from "../stores/storeRows";
import { StoresRepository } from "../stores/StoresRepository";
import { defineConnector } from "../types";

// Seenly growth hub, area D (Stores): Google Play's store performance
// export (store listing visitors and acquisitions by traffic source, UTM
// source and UTM campaign) from the developer account's Cloud Storage
// bucket into hub_store_daily, and the same months' export by country into
// hub_store_territory_daily. Play rewrites the current month's files every
// day, so each run reads the newest MONTHS files and replaces those months.

const MONTHS = 2;

/** "202612" → "2026-12-01". */
const monthStart = (month: string) =>
  `${month.slice(0, 4)}-${month.slice(4)}-01`;
/** "202612" → "2026-12-31". */
const monthEnd = (month: string) =>
  new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(4)), 0))
    .toISOString()
    .slice(0, 10);

type Config = { bucket: string; packageName: string };

export const googlePlayConnector = defineConnector<Config>({
  id: "google_play",
  label: "Google Play",
  description:
    "Google Play store listing visitors and installs by traffic source and campaign.",
  cadence: { every: "day", afterHourUtc: 8 },
  available: true,
  credential: {
    provider: "google_play",
    label: "Google Cloud service account key",
    help: "A service account invited to the Play Console with access to app reports; paste its JSON key.",
    fields: [
      {
        name: "serviceAccountJson",
        label: "Service account JSON",
        multiline: true,
        env: "GOOGLE_PLAY_SERVICE_ACCOUNT_JSON",
      },
    ],
  },
  config: {
    fields: [
      {
        name: "bucket",
        label: "Reports bucket",
        placeholder: "pubsite_prod_…",
        help: "Play Console → Download reports → Copy Cloud Storage URI.",
        env: "GOOGLE_PLAY_REPORTS_BUCKET",
      },
      {
        name: "packageName",
        label: "Package name",
        placeholder: "com.example.app",
        env: "GOOGLE_PLAY_PACKAGE_NAME",
      },
    ],
    schema: z.object({
      bucket: z.string().transform(bucketName).pipe(z.string().min(1)),
      packageName: z.string().trim().min(1),
    }),
  },
  // Only the key: Play can take a day to grant a new account the bucket,
  // and the run says so then.
  check: async ({ secret, now }) => {
    await storageToken(serviceAccount(secret), now);
  },
  run: async ({ project, config, secret, now }) => {
    const token = await storageToken(serviceAccount(secret), now);
    const names = await listObjects(
      token,
      config.bucket,
      `stats/store_performance/store_performance_${config.packageName}_`,
    );
    const reports = names.flatMap((name) => {
      const file = reportFile(name, config.packageName);
      return file ? [{ name, ...file }] : [];
    });
    const files = sort(
      reports.filter((file) => file.kind === "traffic_source"),
      (a, b) => a.month.localeCompare(b.month),
    ).slice(-MONTHS);
    const [first] = files;
    const last = files.at(-1);
    if (!first || !last) {
      return {
        rowsWritten: 0,
        message:
          "No store performance reports yet: Play writes them once the store listing has visitors.",
      };
    }
    const rows = new Map<string, StoreDailyRow>();
    for (const file of files) {
      const bytes = await downloadObject(token, config.bucket, file.name);
      addPlayTrafficReport(rows, decodeReportBytes(bytes));
    }
    const fromDate = monthStart(first.month);
    const values = [...rows.values()];
    await StoresRepository.replaceFrom(
      project.id,
      "google_play",
      fromDate,
      values,
    );

    // The same months by country, when Play has written them.
    const countries = reports.filter(
      (file) => file.kind === "country" && file.month >= first.month,
    );
    if (countries.length > 0) {
      const territories = new Map<string, StoreTerritoryRow>();
      for (const file of countries) {
        const bytes = await downloadObject(token, config.bucket, file.name);
        addPlayCountryReport(territories, decodeReportBytes(bytes));
      }
      await BreakdownsRepository.replaceStoreTerritories(
        project.id,
        "google_play",
        [...territories.values()],
        { start: fromDate, end: monthEnd(last.month) },
      );
    }
    const installs = values.reduce((sum, row) => sum + (row.downloads ?? 0), 0);
    return {
      rowsWritten: values.length,
      dataThrough: newestDate(values),
      message: `${installs.toLocaleString("en-US")} acquisitions since ${fromDate}`,
    };
  },
});
