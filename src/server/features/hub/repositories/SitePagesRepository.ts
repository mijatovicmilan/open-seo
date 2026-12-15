import { and, asc, count, eq, isNull, lt, sql } from "drizzle-orm";
import { db } from "@/db";
import { runBatch } from "@/db/runBatch";
import { hubSitePages } from "@/db/schema";
import { chunkForInsert } from "../hubDb";

// Seenly growth hub (fork feature, see FORK-CHANGES.md): the site's pages,
// keyed by (project_id, path). Scoped by project_id; callers authorize it.

export type SitePageRow = typeof hubSitePages.$inferSelect;

/** Records the pages a sitemap read found, at `seenAt`: new ones are
 *  added, known ones refreshed (and un-removed); pages the sitemap listed
 *  before but not now are marked removed. Returns how many were new and
 *  how many dropped out. */
async function syncFromSitemap(
  projectId: string,
  pages: { url: string; path: string; lastmod: string | null }[],
  seenAt: string,
): Promise<{ added: number; removed: number }> {
  const [before] = await db
    .select({ total: count() })
    .from(hubSitePages)
    .where(eq(hubSitePages.projectId, projectId));

  const rows = pages.map((page) => ({
    projectId,
    path: page.path,
    url: page.url,
    inSitemap: true,
    lastmod: page.lastmod,
    firstSeenAt: seenAt,
    lastSeenAt: seenAt,
    removedAt: null,
  }));
  await runBatch((tx) => [
    ...chunkForInsert(rows, 8).map((chunk) =>
      tx
        .insert(hubSitePages)
        .values(chunk)
        .onConflictDoUpdate({
          target: [hubSitePages.projectId, hubSitePages.path],
          set: {
            url: sql`excluded.url`,
            inSitemap: true,
            lastmod: sql`excluded.lastmod`,
            lastSeenAt: sql`excluded.last_seen_at`,
            removedAt: null,
          },
        }),
    ),
    tx
      .update(hubSitePages)
      .set({ inSitemap: false, removedAt: seenAt })
      .where(
        and(
          eq(hubSitePages.projectId, projectId),
          eq(hubSitePages.inSitemap, true),
          lt(hubSitePages.lastSeenAt, seenAt),
        ),
      ),
  ]);

  const [[after], [removed]] = await Promise.all([
    db
      .select({ total: count() })
      .from(hubSitePages)
      .where(eq(hubSitePages.projectId, projectId)),
    db
      .select({ total: count() })
      .from(hubSitePages)
      .where(
        and(
          eq(hubSitePages.projectId, projectId),
          eq(hubSitePages.removedAt, seenAt),
        ),
      ),
  ]);
  return {
    added: Number(after?.total ?? 0) - Number(before?.total ?? 0),
    removed: Number(removed?.total ?? 0),
  };
}

/** The pages a sitemap lists now, by path. */
async function listInSitemap(projectId: string): Promise<SitePageRow[]> {
  return db
    .select()
    .from(hubSitePages)
    .where(
      and(
        eq(hubSitePages.projectId, projectId),
        eq(hubSitePages.inSitemap, true),
        isNull(hubSitePages.removedAt),
      ),
    )
    .orderBy(asc(hubSitePages.path));
}

export const SitePagesRepository = { syncFromSitemap, listInSitemap } as const;
