import { and, asc, eq, gte, lte } from "drizzle-orm";
import { db } from "@/db";
import { runBatch } from "@/db/runBatch";
import { hubStoreDaily } from "@/db/schema";
import { chunkForInsert } from "../hubDb";
import type { StoreDailyRow, StoreId } from "./storeRows";

// Seenly growth hub, Stores (fork feature, see FORK-CHANGES.md):
// hub_store_daily. Scoped by project_id; callers authorize it.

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

export const StoresRepository = { replaceFrom, listRange } as const;
