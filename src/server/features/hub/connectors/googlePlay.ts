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
  addPlayTrafficReport,
  decodeReportBytes,
  reportMonth,
} from "../stores/googlePlayReport";
import { newestDate, type StoreDailyRow } from "../stores/storeRows";
import { StoresRepository } from "../stores/StoresRepository";
import { defineConnector } from "../types";

// Seenly growth hub, area D (Stores): Google Play's store performance
// export (store listing visitors and acquisitions by traffic source, UTM
// source and UTM campaign) from the developer account's Cloud Storage
// bucket into hub_store_daily. Play rewrites the current month's file every
// day, so each run reads the newest MONTHS files and replaces those months.

const MONTHS = 2;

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
    const files = sort(
      names.flatMap((name) => {
        const month = reportMonth(name, config.packageName);
        return month ? [{ name, month }] : [];
      }),
      (a, b) => a.month.localeCompare(b.month),
    ).slice(-MONTHS);
    const [first] = files;
    if (!first) {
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
    const fromDate = `${first.month.slice(0, 4)}-${first.month.slice(4)}-01`;
    const values = [...rows.values()];
    await StoresRepository.replaceFrom(
      project.id,
      "google_play",
      fromDate,
      values,
    );
    const installs = values.reduce((sum, row) => sum + (row.downloads ?? 0), 0);
    return {
      rowsWritten: values.length,
      dataThrough: newestDate(values),
      message: `${installs.toLocaleString("en-US")} acquisitions since ${fromDate}`,
    };
  },
});
