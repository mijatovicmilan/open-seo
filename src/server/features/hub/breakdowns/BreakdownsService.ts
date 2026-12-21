import { sort } from "remeda";
import { GscHistoryRepository } from "@/server/features/gsc-history/repositories/GscHistoryRepository";
import { AnalyticsSourceRepository } from "@/server/features/posthog/repositories/AnalyticsSourceRepository";
import { alpha2FromAlpha3 } from "@/shared/countryCodes";
import { HUB_TRAFFIC_DIMENSIONS } from "@/shared/hubEnums";
import { addDays, settledSearchEnd } from "../hubDb";
import { zonedDay } from "../traffic/zonedDays";
import { BreakdownsRepository } from "./BreakdownsRepository";

// Seenly growth hub, breakdowns (fork feature, see FORK-CHANGES.md): visits
// by country, device, browser and OS (PostHog, days in its zone ending
// today) and Google search clicks by country and device (Search Console,
// days ending at Google's newest final day, as Flow counts them), each for
// the range and the one before it.

type Range = { start: string; end: string };
type Periods = { current: Range; previous: Range };

/** The `days` ending at `end`, and the `days` before them. */
function periodsEnding(end: string, days: number): Periods {
  const start = addDays(end, -(days - 1));
  return {
    current: { start, end },
    previous: { start: addDays(start, -days), end: addDays(start, -1) },
  };
}

/** The numbers a breakdown row sums: what `empty` holds, at zero. */
type Fields<K extends string> = {
  keys: readonly K[];
  empty: () => Record<K, number>;
  sortBy: K;
};

const VISIT_FIELDS: Fields<"sessions" | "visitors"> = {
  keys: ["sessions", "visitors"],
  empty: () => ({ sessions: 0, visitors: 0 }),
  sortBy: "sessions",
};
const SEARCH_FIELDS: Fields<"clicks" | "impressions"> = {
  keys: ["clicks", "impressions"],
  empty: () => ({ clicks: 0, impressions: 0 }),
  sortBy: "clicks",
};

/** Current and previous numbers per key, biggest current first. */
function merge<K extends string>(
  current: Array<{ key: string } & Record<K, number>>,
  previous: Array<{ key: string } & Record<K, number>>,
  fields: Fields<K>,
) {
  type Merged = {
    key: string;
    current: Record<K, number>;
    previous: Record<K, number>;
  };
  const byKey = new Map<string, Merged>();
  const add = (row: (typeof current)[number], side: "current" | "previous") => {
    let entry = byKey.get(row.key);
    if (!entry) {
      entry = {
        key: row.key,
        current: fields.empty(),
        previous: fields.empty(),
      };
      byKey.set(row.key, entry);
    }
    const target = entry[side];
    for (const field of fields.keys) target[field] += row[field];
  };
  for (const row of current) add(row, "current");
  for (const row of previous) add(row, "previous");
  const by = fields.sortBy;
  return sort(
    [...byKey.values()],
    (a, b) =>
      b.current[by] - a.current[by] ||
      b.previous[by] - a.previous[by] ||
      a.key.localeCompare(b.key),
  );
}

type DimSum = Awaited<ReturnType<typeof BreakdownsRepository.sumTrafficDims>>;

/** One dimension's rows, keyed by value. */
const rowsOf = (rows: DimSum, dimension: string) =>
  rows
    .filter((row) => row.dimension === dimension)
    .map((row) => ({ ...row, key: row.value }));

async function visits(projectId: string, days: number, channel: string | null) {
  const analytics = await AnalyticsSourceRepository.get(projectId);
  const timeZone = analytics?.posthogTimeZone ?? "UTC";
  const periods = periodsEnding(zonedDay(new Date(), timeZone), days);
  const [current, previous, firstDate] = await Promise.all([
    BreakdownsRepository.sumTrafficDims(projectId, periods.current, channel),
    BreakdownsRepository.sumTrafficDims(projectId, periods.previous, channel),
    BreakdownsRepository.firstTrafficDimDate(projectId),
  ]);
  const [country, device, browser, os] = HUB_TRAFFIC_DIMENSIONS.map(
    (dimension) =>
      merge(
        rowsOf(current, dimension),
        rowsOf(previous, dimension),
        VISIT_FIELDS,
      ),
  );
  return {
    timeZone,
    periods,
    /** The period before starts ahead of the first stored day (the sync
     *  reads 90 days), so its numbers are short and changes read high. */
    previousPartial: !firstDate || firstDate > periods.previous.start,
    country: country ?? [],
    device: device ?? [],
    browser: browser ?? [],
    os: os ?? [],
  };
}

async function search(projectId: string, days: number) {
  const [stored, state] = await Promise.all([
    GscHistoryRepository.newestSegmentDay(projectId),
    GscHistoryRepository.getSyncState(projectId),
  ]);
  const newest = settledSearchEnd(stored, state?.settledThrough, new Date());
  if (!newest) return { periods: null, country: [], device: [] };
  const periods = periodsEnding(newest, days);
  const read = (range: Range, by: "country" | "device") =>
    GscHistoryRepository.aggregateSegments(projectId, range, by);
  const [countryNow, countryBefore, deviceNow, deviceBefore] =
    await Promise.all([
      read(periods.current, "country"),
      read(periods.previous, "country"),
      read(periods.current, "device"),
      read(periods.previous, "device"),
    ]);
  // Alpha-2 like every other source; "" for Search Console's unknown "zzz".
  const iso2 = (rows: typeof countryNow) =>
    rows.map((row) => ({ ...row, key: alpha2FromAlpha3(row.key) ?? "" }));
  return {
    periods,
    country: merge(iso2(countryNow), iso2(countryBefore), SEARCH_FIELDS),
    device: merge(deviceNow, deviceBefore, SEARCH_FIELDS),
  };
}

/** What the hub's breakdown cards show for the last `days`; the visits
 *  of one `channel` when given. */
async function getBreakdowns(
  projectId: string,
  days: number,
  channel: string | null = null,
) {
  const [visitRows, searchRows] = await Promise.all([
    visits(projectId, days, channel),
    search(projectId, days),
  ]);
  return { days, channel, visits: visitRows, search: searchRows };
}

export const BreakdownsService = { getBreakdowns } as const;
