import { and, asc, eq, gte, isNull, sql } from "drizzle-orm";
import { db } from "@/db";
import { runBatch } from "@/db/runBatch";
import { bingDailyTerms, hubBingUrlInfo, hubSitePages } from "@/db/schema";
import { chunkForInsert } from "../hubDb";

// Seenly growth hub, Index (fork feature, see FORK-CHANGES.md): Bing's
// GetUrlInfo answer per page (the latest only) and Bing's page impressions,
// which together give each page's Bing state. Scoped by project_id; callers
// authorize it.

const info = hubBingUrlInfo;

export type BingUrlInfoRow = typeof hubBingUrlInfo.$inferSelect;

/** Live site pages, never-checked first, then the longest unchecked. */
async function listToCheck(projectId: string, limit: number) {
  const checkedAt = sql<string>`coalesce(${info.checkedAt}, '')`;
  return db
    .select({ path: hubSitePages.path, url: hubSitePages.url })
    .from(hubSitePages)
    .leftJoin(
      info,
      and(
        eq(info.projectId, hubSitePages.projectId),
        eq(info.path, hubSitePages.path),
      ),
    )
    .where(
      and(
        eq(hubSitePages.projectId, projectId),
        isNull(hubSitePages.removedAt),
      ),
    )
    .orderBy(asc(checkedAt), asc(hubSitePages.path))
    .limit(limit);
}

async function upsert(
  projectId: string,
  rows: Omit<BingUrlInfoRow, "projectId">[],
): Promise<void> {
  const values = rows.map((row) => ({ projectId, ...row }));
  await runBatch((tx) =>
    chunkForInsert(values, 6).map((chunk) =>
      tx
        .insert(info)
        .values(chunk)
        .onConflictDoUpdate({
          target: [info.projectId, info.path],
          set: {
            checkedAt: sql`excluded.checked_at`,
            httpStatus: sql`excluded.http_status`,
            lastCrawledAt: sql`excluded.last_crawled_at`,
            discoveredAt: sql`excluded.discovered_at`,
          },
        }),
    ),
  );
}

async function listInfo(projectId: string): Promise<BingUrlInfoRow[]> {
  return db.select().from(info).where(eq(info.projectId, projectId));
}

/** Bing's page impressions per URL since `since` (YYYY-MM-DD). */
async function listPageImpressions(projectId: string, since: string) {
  const t = bingDailyTerms;
  const rows = await db
    .select({ url: t.term, impressions: sql`sum(${t.impressions})` })
    .from(t)
    .where(
      and(eq(t.projectId, projectId), eq(t.kind, "page"), gte(t.date, since)),
    )
    .groupBy(t.term);
  return rows.map((row) => ({
    url: row.url,
    impressions: Number(row.impressions ?? 0),
  }));
}

export const BingIndexRepository = {
  listToCheck,
  upsert,
  listInfo,
  listPageImpressions,
} as const;
