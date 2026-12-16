import { z } from "zod";
import { logDryOutbound } from "@/server/lib/dryOutbound";
import {
  BreakdownsRepository,
  type StoreTerritoryRow,
} from "../breakdowns/BreakdownsRepository";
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
  addAppStoreReport,
  APP_STORE_REPORT_KINDS,
  APP_STORE_REPORTS,
} from "../stores/appStoreReport";
import { newestDate, type StoreDailyRow } from "../stores/storeRows";
import { StoresRepository } from "../stores/StoresRepository";
import { defineConnector, HubSetupError } from "../types";

// Seenly growth hub, area D (Stores): App Store Connect Analytics Reports
// into hub_store_daily. Apple produces an app's daily reports only after an
// ongoing report request exists; the first run makes that one request (the
// connector's only write) and later runs read the detailed Discovery and
// Engagement report (impressions, page views) and App Downloads report
// (first-time downloads, redownloads) by source type, referrer and
// campaign into hub_store_daily, and by territory into
// hub_store_territory_daily. Each run re-reads the last WINDOW_DAYS processing days, since
// Apple adds late events to later days' files.
// The key file cannot be read from disk in a Worker: the private key is
// pasted (or set as APP_STORE_CONNECT_PRIVATE_KEY in .env).

const WINDOW_DAYS = 14;

const stateSchema = z
  .object({
    requestId: z.string().optional(),
    requestedAt: z.string().optional(),
  })
  .catch({});

type Config = { appId: string };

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
    ],
    schema: z.object({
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
  }) => {
    const token = await appStoreToken(appStoreKey(secret), now);
    const saved = stateSchema.parse(state);
    const ongoing = (await listReportRequests(token, config.appId)).filter(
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
      await saveState({
        requestId: request.id,
        requestedAt: saved.requestedAt,
      });
    }

    const reports = await listReports(token, request.id);
    const fromDate = utcDaysBefore(now, WINDOW_DAYS);
    const rows = new Map<string, StoreDailyRow>();
    const territories = new Map<string, StoreTerritoryRow>();
    let waiting = false;
    for (const kind of APP_STORE_REPORT_KINDS) {
      const report = reports.find(
        (entry) => entry.attributes.name === APP_STORE_REPORTS[kind],
      );
      const instances = report
        ? (await listDailyInstances(token, report.id)).filter(
            (instance) => instance.attributes.processingDate >= fromDate,
          )
        : [];
      if (instances.length === 0) waiting = true;
      for (const instance of instances) {
        for (const text of await downloadInstance(token, instance.id)) {
          addAppStoreReport(rows, territories, kind, text, fromDate);
        }
      }
    }
    // Both reports must have arrived, or replacing the window would drop
    // the other one's numbers.
    if (waiting) {
      return {
        rowsWritten: 0,
        message: "Waiting for Apple's first daily reports.",
      };
    }
    const values = [...rows.values()];
    await StoresRepository.replaceFrom(
      project.id,
      "app_store",
      fromDate,
      values,
    );
    await BreakdownsRepository.replaceStoreTerritories(
      project.id,
      "app_store",
      [...territories.values()],
      { start: fromDate, end: utcDay(now) },
    );
    const downloads = values.reduce(
      (sum, row) => sum + (row.downloads ?? 0),
      0,
    );
    return {
      rowsWritten: values.length,
      dataThrough: newestDate(values),
      message: `${downloads.toLocaleString("en-US")} downloads in the last ${WINDOW_DAYS} days`,
    };
  },
});
