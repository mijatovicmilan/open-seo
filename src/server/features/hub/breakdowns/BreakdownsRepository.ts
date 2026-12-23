import { and, eq, gte, lte, min, sum } from "drizzle-orm";
import { db } from "@/db";
import { runBatch } from "@/db/runBatch";
import { hubStoreTerritoryDaily, hubTrafficDimsDaily } from "@/db/schema";
import type { HUB_STORES, HUB_TRAFFIC_DIMENSIONS } from "@/shared/hubEnums";
import { chunkForInsert } from "../hubDb";

// Seenly growth hub, breakdowns (fork feature, see FORK-CHANGES.md):
// hub_traffic_dims_daily and hub_store_territory_daily. Scoped by
// project_id; callers authorize it.

export type TrafficDimension = (typeof HUB_TRAFFIC_DIMENSIONS)[number];
type StoreId = (typeof HUB_STORES)[number];
/** Inclusive days, YYYY-MM-DD. */
type DayRange = { start: string; end: string };

export type TrafficDimRow = {
  date: string;
  dimension: TrafficDimension;
  /** ISO-2 upper case for country; "" when PostHog could not tell. */
  value: string;
  /** The hub channel, as in hub_traffic_daily. */
  channel: string;
  sessions: number;
  visitors: number;
};

export type StoreTerritoryRow = {
  date: string;
  /** ISO-2, upper case. */
  territory: string;
  impressions: number | null;
  pageViews: number | null;
  downloads: number | null;
};

/** Replaces the days of `range` with `rows`, in one batch, as
 *  TrafficRepository.replaceTraffic does for hub_traffic_daily. Rows
 *  outside the range are dropped. */
async function replaceTrafficDims(
  projectId: string,
  rows: TrafficDimRow[],
  range: DayRange,
): Promise<void> {
  const values = rows
    .filter((row) => row.date >= range.start && row.date <= range.end)
    .map((row) => ({ projectId, ...row }));
  await runBatch((tx) => [
    tx
      .delete(hubTrafficDimsDaily)
      .where(
        and(
          eq(hubTrafficDimsDaily.projectId, projectId),
          gte(hubTrafficDimsDaily.date, range.start),
          lte(hubTrafficDimsDaily.date, range.end),
        ),
      ),
    ...chunkForInsert(values, 7).map((chunk) =>
      tx.insert(hubTrafficDimsDaily).values(chunk),
    ),
  ]);
}

/** Replaces one store's days of `range` with `rows`, atomically, as
 *  StoresRepository.replaceFrom does for hub_store_daily: the report for
 *  those days is complete in `rows`, so territories it no longer lists go
 *  away too. */
async function replaceStoreTerritories(
  projectId: string,
  store: StoreId,
  rows: StoreTerritoryRow[],
  range: DayRange,
): Promise<void> {
  const values = rows
    .filter((row) => row.date >= range.start && row.date <= range.end)
    .map((row) => ({ projectId, store, ...row }));
  await runBatch((tx) => [
    tx
      .delete(hubStoreTerritoryDaily)
      .where(
        and(
          eq(hubStoreTerritoryDaily.projectId, projectId),
          eq(hubStoreTerritoryDaily.store, store),
          gte(hubStoreTerritoryDaily.date, range.start),
          lte(hubStoreTerritoryDaily.date, range.end),
        ),
      ),
    ...chunkForInsert(values, 7).map((chunk) =>
      tx.insert(hubStoreTerritoryDaily).values(chunk),
    ),
  ]);
}

/** One store's territory rows over `range`. */
async function listStoreTerritories(
  projectId: string,
  store: StoreId,
  range: DayRange,
): Promise<StoreTerritoryRow[]> {
  const t = hubStoreTerritoryDaily;
  return db
    .select({
      date: t.date,
      territory: t.territory,
      impressions: t.impressions,
      pageViews: t.pageViews,
      downloads: t.downloads,
    })
    .from(t)
    .where(
      and(
        eq(t.projectId, projectId),
        eq(t.store, store),
        gte(t.date, range.start),
        lte(t.date, range.end),
      ),
    );
}

/** Sessions and visitors per dimension and value over a range, of every
 *  channel or of one. */
async function sumTrafficDims(
  projectId: string,
  range: DayRange,
  channel: string | null = null,
) {
  const t = hubTrafficDimsDaily;
  const rows = await db
    .select({
      dimension: t.dimension,
      value: t.value,
      sessions: sum(t.sessions),
      visitors: sum(t.visitors),
    })
    .from(t)
    .where(
      and(
        eq(t.projectId, projectId),
        gte(t.date, range.start),
        lte(t.date, range.end),
        channel === null ? undefined : eq(t.channel, channel),
      ),
    )
    .groupBy(t.dimension, t.value);
  return rows.map((row) => ({
    dimension: row.dimension,
    value: row.value,
    sessions: Number(row.sessions ?? 0),
    visitors: Number(row.visitors ?? 0),
  }));
}

/** The first day with breakdown rows; null before the first sync. */
async function firstTrafficDimDate(projectId: string): Promise<string | null> {
  const [row] = await db
    .select({ first: min(hubTrafficDimsDaily.date) })
    .from(hubTrafficDimsDaily)
    .where(eq(hubTrafficDimsDaily.projectId, projectId));
  return row?.first ?? null;
}

export const BreakdownsRepository = {
  replaceTrafficDims,
  replaceStoreTerritories,
  listStoreTerritories,
  sumTrafficDims,
  firstTrafficDimDate,
} as const;
