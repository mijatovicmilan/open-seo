import { sortBy } from "remeda";
import { z } from "zod";
import type { CRUX_FORM_FACTORS } from "@/shared/hubEnums";
import {
  CWV_LABEL,
  CWV_RATING_LABEL,
  cwvRating,
  formatCwv,
  type CruxMetric,
} from "@/types/schemas/hub-quality";
import { HubSetupError } from "../types";

// Seenly growth hub, area F (Quality): the Chrome UX Report History API.
// One record is up to 40 weekly collection periods (each 28 days) for an
// origin or a URL. Many small sites have no record at all: CrUX publishes
// only origins and pages with enough Chrome visitors, so a 404 is an
// answer ("no data"), not a failure.

const ENDPOINT =
  "https://chromeuxreport.googleapis.com/v1/records:queryHistoryRecord";
const TIMEOUT_MS = 20_000;
// 25 weeks: about six months of history in one call.
const PERIODS = 25;

export type CruxFormFactor = (typeof CRUX_FORM_FACTORS)[number];

export type CruxRow = {
  periodEnd: string;
  metric: CruxMetric;
  p75: number | null;
  good: number | null;
  poor: number | null;
};

// CrUX's metric names; TTFB is still "experimental_" in the API.
const METRIC_NAMES: Record<string, CruxMetric> = {
  largest_contentful_paint: "lcp",
  interaction_to_next_paint: "inp",
  cumulative_layout_shift: "cls",
  first_contentful_paint: "fcp",
  experimental_time_to_first_byte: "ttfb",
  time_to_first_byte: "ttfb",
};

// Values come as numbers, as strings (CLS p75 "0.05") or "NaN" for a
// period without enough data.
const value = z.union([z.number(), z.string(), z.null()]).optional();

const metricSchema = z.object({
  histogramTimeseries: z
    .array(z.object({ densities: z.array(value).optional() }))
    .optional(),
  percentilesTimeseries: z.object({ p75s: z.array(value) }).optional(),
});

const dateSchema = z.object({
  year: z.number(),
  month: z.number(),
  day: z.number(),
});

const recordSchema = z.object({
  record: z.object({
    metrics: z.record(z.string(), z.unknown()),
    collectionPeriods: z.array(z.object({ lastDate: dateSchema })),
  }),
});

function toNumber(raw: z.infer<typeof value>): number | null {
  if (raw === null || raw === undefined) return null;
  const parsed = typeof raw === "number" ? raw : Number(raw);
  return Number.isFinite(parsed) ? parsed : null;
}

const isoDay = (date: z.infer<typeof dateSchema>) =>
  `${date.year}-${String(date.month).padStart(2, "0")}-${String(date.day).padStart(2, "0")}`;

/** One row per collection period and metric; periods with no value for a
 *  metric are left out. Good is the first histogram bin, poor the last. */
export function parseCruxHistory(body: unknown): CruxRow[] {
  const { record } = recordSchema.parse(body);
  const ends = record.collectionPeriods.map((period) =>
    isoDay(period.lastDate),
  );
  const rows: CruxRow[] = [];
  for (const [name, raw] of Object.entries(record.metrics)) {
    const metric = METRIC_NAMES[name];
    const parsed = metricSchema.safeParse(raw);
    if (!metric || !parsed.success) continue;
    const bins = parsed.data.histogramTimeseries ?? [];
    const p75s = parsed.data.percentilesTimeseries?.p75s ?? [];
    ends.forEach((periodEnd, index) => {
      const row = {
        periodEnd,
        metric,
        p75: toNumber(p75s[index]),
        good: toNumber(bins[0]?.densities?.[index]),
        poor: toNumber(bins.at(-1)?.densities?.[index]),
      };
      if (row.p75 !== null || row.good !== null) rows.push(row);
    });
  }
  return rows;
}

/** The record for an origin ("https://example.com") or a page URL; null
 *  when CrUX has no data for it. */
export async function fetchCruxHistory(
  apiKey: string,
  key: { origin: string } | { url: string },
  formFactor: CruxFormFactor,
): Promise<CruxRow[] | null> {
  const response = await fetch(
    `${ENDPOINT}?key=${encodeURIComponent(apiKey)}`,
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        ...key,
        ...(formFactor === "ALL" ? {} : { formFactor }),
        collectionPeriodCount: PERIODS,
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    },
  );
  if (response.status === 404) return null;
  if (response.status === 400 || response.status === 403) {
    const text = await response.text();
    if (/API key not valid|API_KEY_INVALID/i.test(text)) {
      throw new HubSetupError("Google rejected the API key.");
    }
    if (response.status === 403) {
      throw new HubSetupError(
        "The API key may not call the Chrome UX Report API: enable it for the key's Google Cloud project, or lift the key's API restriction.",
      );
    }
    throw new Error(`Chrome UX Report answered 400: ${text.slice(0, 200)}`);
  }
  if (!response.ok) {
    throw new Error(`Chrome UX Report answered ${response.status}.`);
  }
  return parseCruxHistory(await response.json());
}

export type CwvChange = {
  metric: CruxMetric;
  periodEnd: string;
  title: string;
  detail: string;
  severity: "good" | "warn" | "bad";
};

// Only the three Core Web Vitals earn a mark on the charts.
const CORE: readonly CruxMetric[] = ["lcp", "inp", "cls"];
const RANK = { good: 0, ni: 1, poor: 2 } as const;

/** Each time a Core Web Vital's p75 crosses into another rating from one
 *  collection period to the next (rows of one path and form factor). */
export function cwvChanges(rows: readonly CruxRow[]): CwvChange[] {
  const changes: CwvChange[] = [];
  for (const metric of CORE) {
    const series = sortBy(
      rows.filter((row) => row.metric === metric && row.p75 !== null),
      (row) => row.periodEnd,
    );
    for (let i = 1; i < series.length; i += 1) {
      const before = series[i - 1];
      const after = series[i];
      if (before?.p75 == null || after?.p75 == null) continue;
      const from = cwvRating(metric, before.p75);
      const to = cwvRating(metric, after.p75);
      if (from === to) continue;
      const better = RANK[to] < RANK[from];
      changes.push({
        metric,
        periodEnd: after.periodEnd,
        title: `${CWV_LABEL[metric]} ${better ? "improved" : "slipped"} to ${CWV_RATING_LABEL[to].toLowerCase()}`,
        detail: `p75 ${formatCwv(metric, before.p75)} → ${formatCwv(metric, after.p75)} (28 days to ${after.periodEnd})`,
        severity: better ? "good" : to === "poor" ? "bad" : "warn",
      });
    }
  }
  return changes;
}
