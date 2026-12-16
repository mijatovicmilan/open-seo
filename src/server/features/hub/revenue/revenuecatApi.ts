import { sort } from "remeda";
import { z } from "zod";
import { HubSetupError } from "../types";
import { toMinorUnits, type RevenueDay } from "./revenueDays";

// Seenly growth hub, area E (fork feature, see FORK-CHANGES.md): reads a
// RevenueCat project's daily charts over API v2 (Charts & Metrics, GET
// only). Built from RevenueCat's public API v2 reference without a key to
// try it on: untested against a real project. The key is passed in and
// never logged.

const BASE = "https://api.revenuecat.com/v2";
const TIMEOUT_MS = 30_000;
const DAY_RESOLUTION = "0";

const measureSchema = z
  .object({ display_name: z.string().nullish(), unit: z.string().nullish() })
  .passthrough();

// Realtime charts list flat points ({cohort, measure, value}); older ones
// list rows of [timestamp, value, ...]. Both are read.
const pointSchema = z.union([
  z
    .object({
      cohort: z.number(),
      measure: z.number().nullish(),
      segment: z.number().nullish(),
      value: z.number().nullable(),
    })
    .passthrough(),
  z.array(z.union([z.number(), z.string(), z.null()])),
]);

const chartSchema = z
  .object({
    values: z.array(pointSchema),
    measures: z.array(measureSchema).nullish(),
    segments: z
      .array(z.object({ is_total: z.boolean().nullish() }).passthrough())
      .nullish(),
    yaxis_currency: z.string().nullish(),
  })
  .passthrough();

type RevenuecatChart = z.infer<typeof chartSchema>;

async function request(apiKey: string, path: string): Promise<unknown> {
  let response: Response;
  try {
    response = await fetch(`${BASE}${path}`, {
      headers: { Authorization: `Bearer ${apiKey.trim()}` },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch {
    throw new HubSetupError("RevenueCat did not answer.");
  }
  if (response.status === 401 || response.status === 403) {
    throw new HubSetupError(
      "RevenueCat refused the key. Use a v2 secret key with charts_metrics:charts:read.",
    );
  }
  if (response.status === 404) {
    throw new HubSetupError("RevenueCat has no project with that ID.");
  }
  if (response.status === 429) {
    throw new HubSetupError(
      "RevenueCat is rate limiting; the next run retries.",
    );
  }
  if (!response.ok) throw new Error(`RevenueCat answered ${response.status}.`);
  return response.json();
}

const timestampDay = (value: number) =>
  new Date(value > 1e12 ? value : value * 1000).toISOString().slice(0, 10);

type Measure = z.infer<typeof measureSchema>;

/** One measure of a chart as day → value. `pick` returns the measure's
 *  index in the chart's list, or -1 for none (then the map is empty).
 *  Segmented points keep only the total. */
function chartByDay(
  chart: RevenuecatChart,
  pick: (measures: Measure[]) => number = () => 0,
): Map<string, number> {
  const out = new Map<string, number>();
  const measure = pick(chart.measures ?? []);
  if (measure < 0) return out;
  const total = chart.segments?.findIndex((segment) => segment.is_total) ?? -1;
  for (const point of chart.values) {
    if (Array.isArray(point)) {
      const [time, ...values] = point;
      const value = values[measure];
      if (typeof time === "number" && typeof value === "number")
        out.set(timestampDay(time), value);
      continue;
    }
    if ((point.measure ?? 0) !== measure || point.value === null) continue;
    if (point.segment != null && point.segment !== Math.max(0, total)) continue;
    out.set(timestampDay(point.cohort), point.value);
  }
  return out;
}

async function fetchChart(
  apiKey: string,
  projectId: string,
  name: string,
  from: string,
  to: string,
): Promise<RevenuecatChart> {
  const query = new URLSearchParams({
    realtime: "true",
    resolution: DAY_RESOLUTION,
    start_date: from,
    end_date: to,
  });
  const body = await request(
    apiKey,
    `/projects/${encodeURIComponent(projectId)}/charts/${name}?${query}`,
  );
  const parsed = chartSchema.safeParse(body);
  if (!parsed.success)
    throw new Error(`RevenueCat chart ${name} came in an unknown shape.`);
  return parsed.data;
}

/** A cheap read that proves the key can read this project's charts. */
export async function checkRevenuecat(
  apiKey: string,
  projectId: string,
): Promise<void> {
  await request(
    apiKey,
    `/projects/${encodeURIComponent(projectId)}/charts/revenue/options`,
  );
}

/** Daily rows for `from`..`to`, in the currency RevenueCat reports in. */
export async function readRevenuecatDays(
  apiKey: string,
  projectId: string,
  from: string,
  to: string,
): Promise<RevenueDay[]> {
  // One at a time: the Charts API allows only a few requests a minute.
  const read = (name: string) => fetchChart(apiKey, projectId, name, from, to);
  const revenueChart = await read("revenue");
  const newSubscriptions = chartByDay(await read("actives_new"));
  const newTrials = chartByDay(await read("trials_new"));
  const refundsChart = await read("refunds");
  const active = chartByDay(await read("actives"));
  const currency = revenueChart.yaxis_currency ?? "USD";

  // The revenue chart also lists transactions: take the measure named
  // Revenue, else the first.
  const revenue = chartByDay(revenueChart, (measures) =>
    Math.max(
      0,
      measures.findIndex((measure) =>
        /^revenue$/i.test(measure.display_name ?? ""),
      ),
    ),
  );
  // The refunds chart lists an amount and a count; which is which by unit.
  // Without measure details its first value is taken as the amount.
  const refundAmount = chartByDay(refundsChart, (measures) =>
    measures.length
      ? measures.findIndex((measure) => measure.unit && measure.unit !== "#")
      : 0,
  );
  const refundCount = chartByDay(refundsChart, (measures) =>
    measures.findIndex((measure) => measure.unit === "#"),
  );

  const dates = new Set([
    ...revenue.keys(),
    ...newSubscriptions.keys(),
    ...newTrials.keys(),
    ...refundAmount.keys(),
    ...active.keys(),
  ]);
  return sort(
    [...dates].filter((date) => date >= from && date <= to),
    (a, b) => a.localeCompare(b),
  ).map((date) => ({
    date,
    currency,
    newSubscriptions: Math.round(newSubscriptions.get(date) ?? 0),
    newTrials: Math.round(newTrials.get(date) ?? 0),
    trialConversions: null,
    revenue: toMinorUnits(revenue.get(date) ?? 0, currency),
    refunds: toMinorUnits(refundAmount.get(date) ?? 0, currency),
    refundCount: Math.round(refundCount.get(date) ?? 0),
    activeSubscriptions: active.has(date)
      ? Math.round(active.get(date) ?? 0)
      : null,
  }));
}
