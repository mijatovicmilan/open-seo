import { z } from "zod";
import { logDryOutbound } from "@/server/lib/dryOutbound";
import { BreakdownsRepository } from "../breakdowns/BreakdownsRepository";
import { utcDay, utcDaysBefore } from "../hubDb";
import {
  appStoreKey,
  appStoreToken,
  checkApp,
  createOngoingRequest,
  downloadInstance,
  listDailyInstances,
  listReportRequests,
  listReports,
} from "../stores/appStoreClient";
import {
  APP_STORE_REPORT_IDS,
  APP_STORE_REPORTS,
  type AppStoreInstance,
  type AppStoreReportId,
  foldAppStoreReports,
} from "../stores/appStoreReport";
import { newestDate } from "../stores/storeRows";
import { StoresRepository } from "../stores/StoresRepository";
import { defineConnector, HubSetupError } from "../types";

// Seenly growth hub, area D (Stores): App Store Connect Analytics Reports
// into hub_store_daily. Apple produces an app's daily reports only after an
// ongoing report request exists; the first run makes that one request (the
// connector's only write) and later runs read the Discovery and Engagement
// reports (impressions, page views) and the App Downloads reports
// (first-time downloads, redownloads), Standard and Detailed, by source
// type, referrer and campaign into hub_store_daily, and by territory into
// hub_store_territory_daily (appStoreReport.ts says how they combine). Each
// run re-reads the last WINDOW_DAYS processing days, since Apple restates
// recent days in later days' files.
// The key file cannot be read from disk in a Worker: the private key is
// pasted (or set as APP_STORE_CONNECT_PRIVATE_KEY in .env).

const WINDOW_DAYS = 14;
/** Days a kind of numbers may wait on Apple before the run fails. */
const WAITING_DAYS = 2;

const stateSchema = z
  .object({
    requestId: z.string().optional(),
    requestedAt: z.string().optional(),
    /** First day a kind of numbers had no report. */
    waitingSince: z.string().optional(),
  })
  .catch({});

type Config = { appId: string; snapshotId?: string };

export const appStoreConnector = defineConnector<Config>({
  id: "app_store",
  label: "App Store",
  description:
    "App Store impressions, product page views and downloads by source and campaign.",
  cadence: { every: "day", afterHourUtc: 8 },
  available: true,
  credential: {
    provider: "app_store_connect",
    label: "App Store Connect API key",
    help: "Users and Access → Integrations → App Store Connect API: a team key with the Sales and Reports role. Apple needs an Admin key once to start the reports; after that this key reads them.",
    fields: [
      { name: "keyId", label: "Key ID", env: "APP_STORE_CONNECT_KEY_ID" },
      {
        name: "issuerId",
        label: "Issuer ID",
        env: "APP_STORE_CONNECT_ISSUER_ID",
      },
      {
        name: "privateKey",
        label: "Private key (.p8 contents)",
        multiline: true,
        env: "APP_STORE_CONNECT_PRIVATE_KEY",
      },
    ],
  },
  config: {
    fields: [
      { name: "appId", label: "Apple app ID", placeholder: "6825651429" },
      {
        name: "snapshotId",
        label: "Existing Apple history request ID",
        optional: true,
        help: "With a one-time snapshot ID, Refresh now fills missing days only. Clear it for regular refreshes. Scheduled syncs stay daily.",
      },
    ],
    schema: z.object({
      snapshotId: z.string().trim().min(1).optional(),
      appId: z.string().trim().regex(/^\d+$/, "The Apple app ID is a number."),
    }),
  },
  check: async ({ config, secret, now }) => {
    await checkApp(await appStoreToken(appStoreKey(secret), now), config.appId);
  },
  run: async ({
    project,
    config,
    secret,
    state,
    saveState,
    now,
    dryOutbound,
    trigger,
  }) => {
    const token = await appStoreToken(appStoreKey(secret), now);
    const saved = stateSchema.parse(state);
    const requests = await listReportRequests(token, config.appId);
    if (trigger === "manual" && config.snapshotId) {
      const snapshot = requests.find(
        (entry) =>
          entry.id === config.snapshotId &&
          entry.attributes.accessType === "ONE_TIME_SNAPSHOT",
      );
      if (!snapshot)
        throw new HubSetupError(
          "No matching one-time snapshot request for this Apple app.",
        );
      return importSnapshot(project.id, token, snapshot.id, utcDay(now));
    }
    const ongoing = requests.filter(
      (request) => request.attributes.accessType === "ONGOING",
    );
    const request = ongoing.find(
      (entry) => !entry.attributes.stoppedDueToInactivity,
    );
    if (!request) {
      if (ongoing.length > 0) {
        throw new HubSetupError(
          "Apple stopped this app's daily reports after they went unread. Delete the stopped report request in App Store Connect, then refresh.",
        );
      }
      if (dryOutbound) {
        logDryOutbound("App Store analytics report request", {
          appId: config.appId,
        });
        return { message: "Dry run: the daily report request was not sent." };
      }
      const requestId = await createOngoingRequest(token, config.appId);
      await saveState({ requestId, requestedAt: now.toISOString() });
      return {
        rowsWritten: 0,
        message:
          "Asked Apple for daily reports. The first ones arrive within one or two days.",
      };
    }
    if (saved.requestId !== request.id) {
      await saveState({ ...saved, requestId: request.id });
    }

    const today = utcDay(now);
    const fromDate = utcDaysBefore(now, WINDOW_DAYS);
    const instances = await reportFiles(token, request.id, fromDate);

    const range = { start: fromDate, end: today };
    const [storedRows, storedTerritories] = await Promise.all([
      StoresRepository.listRange(project.id, fromDate, today),
      BreakdownsRepository.listStoreTerritories(project.id, "app_store", range),
    ]);
    const fold = foldAppStoreReports({
      instances,
      fromDate,
      existing: {
        rows: storedRows.map(({ projectId: _projectId, ...row }) => row),
        territories: storedTerritories,
      },
    });
    if (fold.waiting.length < 2) {
      await StoresRepository.replaceFrom(
        project.id,
        "app_store",
        fromDate,
        fold.rows,
      );
      await BreakdownsRepository.replaceStoreTerritories(
        project.id,
        "app_store",
        fold.territories,
        range,
      );
    }

    // A kind of numbers with no report at all is waiting on Apple; past
    // WAITING_DAYS the run fails, naming the reports, rather than looking
    // synced.
    const missingNames = fold.missing
      .filter((id) => fold.waiting.some((kind) => id.startsWith(kind)))
      .map((id) => APP_STORE_REPORTS[id]);
    const waitingSince =
      fold.waiting.length > 0 ? (saved.waitingSince ?? today) : undefined;
    if (waitingSince !== saved.waitingSince) {
      await saveState({ ...saved, requestId: request.id, waitingSince });
    }
    if (waitingSince) {
      const message = `Apple has sent no ${missingNames.join(" or ")} since ${waitingSince}.`;
      if (waitingSince < utcDaysBefore(now, WAITING_DAYS)) {
        throw new HubSetupError(message);
      }
      if (fold.waiting.length === 2) {
        return { rowsWritten: 0, message: `Waiting for Apple: ${message}` };
      }
    }

    const downloads = fold.rows.reduce(
      (sum, row) => sum + (row.downloads ?? 0),
      0,
    );
    const noDetail = fold.missing.filter(
      (id) => id === "downloadsDetailed" || id === "engagementDetailed",
    );
    const parts = [
      `${downloads.toLocaleString("en-US")} downloads in the last ${WINDOW_DAYS} days`,
      waitingSince ? `no ${missingNames.join(" or ")} yet` : null,
      !waitingSince && noDetail.length > 0
        ? `no referrers or campaigns: Apple sent no ${noDetail.map((id) => APP_STORE_REPORTS[id]).join(" or ")}`
        : null,
    ];
    return {
      rowsWritten: fold.rows.length,
      dataThrough: newestDate(fold.rows),
      message: parts.filter(Boolean).join(" · "),
    };
  },
});

async function reportFiles(token: string, requestId: string, fromDate: string) {
  const reports = await listReports(token, requestId);
  const instances: Partial<Record<AppStoreReportId, AppStoreInstance[]>> = {};
  for (const id of APP_STORE_REPORT_IDS) {
    const report = reports.find(
      (entry) => entry.attributes.name === APP_STORE_REPORTS[id],
    );
    const listed = report
      ? (await listDailyInstances(token, report.id)).filter(
          (instance) => instance.attributes.processingDate >= fromDate,
        )
      : [];
    const files: AppStoreInstance[] = [];
    for (const instance of listed) {
      files.push({
        processingDate: instance.attributes.processingDate,
        texts: await downloadInstance(token, instance.id),
      });
    }
    instances[id] = files;
  }

  return instances;
}

/** A manual, read-only request to Apple. Use report dates in the files,
 *  not the day Apple generated the snapshot. Existing days belong to the
 *  ongoing feed and must not be summed with a second source breakdown. */
async function importSnapshot(
  projectId: string,
  token: string,
  requestId: string,
  today: string,
) {
  const fromDate = "1970-01-01";
  const instances = await reportFiles(token, requestId, fromDate);
  if (
    [instances.downloadsStandard, instances.engagementStandard].some(
      (files) => !files?.length || files.some((file) => !file.texts.length),
    )
  ) {
    throw new HubSetupError(
      "Apple has not provided both Standard reports for this snapshot. Check its status and expiry.",
    );
  }
  const [stored, regions] = await Promise.all([
    StoresRepository.listRange(projectId, fromDate, today),
    BreakdownsRepository.listStoreTerritories(projectId, "app_store", {
      start: fromDate,
      end: today,
    }),
  ]);
  const existing = stored.filter((row) => row.store === "app_store");
  const { rows, territories } = foldAppStoreReports({
    instances,
    fromDate,
    existing: { rows: existing, territories: regions },
    snapshotBefore: today,
  });
  const days = new Set(rows.map((row) => row.date));
  if (rows.length) {
    await StoresRepository.insertHistory(projectId, rows, territories);
  }
  return {
    rowsWritten: rows.length,
    dataThrough: newestDate([...existing, ...rows]),
    message: `Apple snapshot filled gaps on ${days.size} days. Only campaigns Apple disclosed are included.`,
  };
}
