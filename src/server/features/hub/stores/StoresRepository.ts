import { and, asc, eq, gte, lte, sql } from "drizzle-orm";
import { db } from "@/db";
import { runBatch } from "@/db/runBatch";
import { hubStoreDaily, hubStoreTerritoryDaily } from "@/db/schema";
import type { StoreTerritoryRow } from "../breakdowns/BreakdownsRepository";
import { chunkForInsert } from "../hubDb";
import type { StoreDailyRow, StoreId } from "./storeRows";

// Seenly growth hub, Stores (fork feature, see FORK-CHANGES.md):
// hub_store_daily and the territory data shared with BreakdownsRepository. Scoped by project_id; callers authorize it.

/** Replaces one store's days from `fromDate` on with `rows`, atomically.
 *  A store's report for those days is complete in `rows`, so days it no
 *  longer lists (withheld under Apple's threshold) go away too. */
async function replaceFrom(
  projectId: string,
  store: StoreId,
  fromDate: string,
  rows: StoreDailyRow[],
): Promise<void> {
  const values = rows
    .filter((row) => row.store === store && row.date >= fromDate)
    .map((row) => ({ projectId, ...row }));
  await runBatch((tx) => [
    tx
      .delete(hubStoreDaily)
      .where(
        and(
          eq(hubStoreDaily.projectId, projectId),
          eq(hubStoreDaily.store, store),
          gte(hubStoreDaily.date, fromDate),
        ),
      ),
    ...chunkForInsert(values, 10).map((chunk) =>
      tx.insert(hubStoreDaily).values(chunk),
    ),
  ]);
}

/** Append missing Apple days with their territories in the same transaction.
 *  A concurrent retry can never replace a recorded count. */
async function insertHistory(
  projectId: string,
  rows: StoreDailyRow[],
  territories: StoreTerritoryRow[],
) {
  const days = rows.map((row) => ({ projectId, ...row }));
  const regions = territories.map((row) => ({
    projectId,
    store: "app_store" as const,
    ...row,
  }));
  const d = hubStoreDaily;
  const t = hubStoreTerritoryDaily;
  // A missing report kind can share its key with a recorded one.
  const fill = (table: typeof d | typeof t) => ({
    impressions: sql`coalesce(${table.impressions}, excluded.impressions)`,
    pageViews: sql`coalesce(${table.pageViews}, excluded.page_views)`,
    downloads: sql`coalesce(${table.downloads}, excluded.downloads)`,
  });
  await runBatch((tx) => [
    ...chunkForInsert(days, 10).map((chunk) =>
      tx
        .insert(d)
        .values(chunk)
        .onConflictDoUpdate({
          target: [
            d.projectId,
            d.store,
            d.date,
            d.sourceType,
            d.referrer,
            d.campaign,
          ],
          set: {
            ...fill(d),
            redownloads: sql`coalesce(${d.redownloads}, excluded.redownloads)`,
          },
        }),
    ),
    ...chunkForInsert(regions, 7).map((chunk) =>
      tx
        .insert(t)
        .values(chunk)
        .onConflictDoUpdate({
          target: [t.projectId, t.store, t.date, t.territory],
          set: fill(t),
        }),
    ),
  ]);
}

async function listRange(projectId: string, from: string, to: string) {
  return db
    .select()
    .from(hubStoreDaily)
    .where(
      and(
        eq(hubStoreDaily.projectId, projectId),
        gte(hubStoreDaily.date, from),
        lte(hubStoreDaily.date, to),
      ),
    )
    .orderBy(asc(hubStoreDaily.date));
}

const countOrNull = (value: unknown) => (value == null ? null : Number(value));

/** Per store and territory: page views and downloads from `from` to `to`,
 *  and downloads in the span before it, from `previousFrom`. */
async function sumTerritories(
  projectId: string,
  previousFrom: string,
  from: string,
  to: string,
) {
  const t = hubStoreTerritoryDaily;
  const current = (column: typeof t.downloads | typeof t.pageViews) =>
    sql`sum(case when ${t.date} >= ${from} then ${column} end)`;
  const rows = await db
    .select({
      store: t.store,
      territory: t.territory,
      pageViews: current(t.pageViews),
      downloads: current(t.downloads),
      previousDownloads: sql`sum(case when ${t.date} < ${from} then ${t.downloads} end)`,
    })
    .from(t)
    .where(
      and(
        eq(t.projectId, projectId),
        gte(t.date, previousFrom),
        lte(t.date, to),
      ),
    )
    .groupBy(t.store, t.territory);
  return rows.map((row) => ({
    store: row.store,
    code: row.territory,
    pageViews: countOrNull(row.pageViews),
    downloads: countOrNull(row.downloads),
    previousDownloads: countOrNull(row.previousDownloads),
  }));
}

export const StoresRepository = {
  replaceFrom,
  insertHistory,
  listRange,
  sumTerritories,
} as const;
