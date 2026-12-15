import { and, asc, eq, gte, lte } from "drizzle-orm";
import { db } from "@/db";
import { runBatch } from "@/db/runBatch";
import { hubRevenueDaily } from "@/db/schema";
import type { HUB_REVENUE_PROVIDERS } from "@/shared/hubEnums";
import { chunkForInsert } from "../hubDb";
import type { RevenueDay } from "./revenueDays";

// Seenly growth hub, area E (fork feature, see FORK-CHANGES.md): daily
// revenue rows, keyed by (project_id, provider, date, currency). Scoped by
// project_id; callers authorize it.

export type RevenueProvider = (typeof HUB_REVENUE_PROVIDERS)[number];
export type RevenueRow = typeof hubRevenueDaily.$inferSelect;

/** Replaces one provider's rows for `from`..`to` with `days`, atomically:
 *  a day the provider now reports nothing for is gone. */
async function replaceDays(
  projectId: string,
  provider: RevenueProvider,
  from: string,
  to: string,
  days: RevenueDay[],
): Promise<void> {
  const rows = days.map((entry) => ({ projectId, provider, ...entry }));
  await runBatch((tx) => [
    tx
      .delete(hubRevenueDaily)
      .where(
        and(
          eq(hubRevenueDaily.projectId, projectId),
          eq(hubRevenueDaily.provider, provider),
          gte(hubRevenueDaily.date, from),
          lte(hubRevenueDaily.date, to),
        ),
      ),
    ...chunkForInsert(rows, 12).map((chunk) =>
      tx.insert(hubRevenueDaily).values(chunk),
    ),
  ]);
}

/** Every provider's rows from `from` on, oldest first. */
async function listSince(
  projectId: string,
  from: string,
): Promise<RevenueRow[]> {
  return db
    .select()
    .from(hubRevenueDaily)
    .where(
      and(
        eq(hubRevenueDaily.projectId, projectId),
        gte(hubRevenueDaily.date, from),
      ),
    )
    .orderBy(asc(hubRevenueDaily.date));
}

export const RevenueRepository = { replaceDays, listSince } as const;
