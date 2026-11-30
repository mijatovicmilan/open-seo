import {
  BING_ERROR,
  BingApiError,
  getBingTermStats,
  getBingTraffic,
} from "@/server/lib/bingClient";
import { decryptSecret } from "@/server/lib/secretBox";
import { BingRepository } from "@/server/features/bing/repositories/BingRepository";

// Fork addition (FORK-CHANGES.md): copies what Bing Webmaster Tools holds
// for each connected project into the database, once a day. Bing keeps about
// six months; stored days older than that stay.

/** A synced project is read again after this long. */
const STALE_AFTER_MS = 20 * 60 * 60 * 1000;

function failureMessage(error: unknown): string {
  if (error instanceof BingApiError) {
    if (error.code === BING_ERROR.invalidApiKey) {
      return "Bing rejected the stored key. Replace it in Settings → Integrations.";
    }
    if (error.code === BING_ERROR.notAuthorized) {
      return "The key's Bing account can no longer read this site.";
    }
    return `Bing: ${error.message}`;
  }
  return "The stored Bing key could not be read. Replace it in Settings → Integrations.";
}

function termRows(
  kind: "query" | "page",
  rows: Awaited<ReturnType<typeof getBingTermStats>>,
) {
  return rows.map((row) => ({
    kind,
    date: row.date,
    term: row.term,
    clicks: row.clicks,
    impressions: row.impressions,
    position: row.avgImpressionPosition,
  }));
}

/** Read Bing's traffic, queries and pages for the project and store them.
 *  A failure is recorded on the connection, not thrown. */
async function syncProject(projectId: string): Promise<void> {
  const connection = await BingRepository.getConnection(projectId);
  if (!connection) return;
  try {
    const apiKey = await decryptSecret(connection.credential.encryptedKey);
    const site = connection.siteUrl;
    const [traffic, queries, pages] = await Promise.all([
      getBingTraffic(apiKey, site),
      getBingTermStats(apiKey, site, "query"),
      getBingTermStats(apiKey, site, "page"),
    ]);
    await BingRepository.writeSync({
      projectId,
      totals: traffic,
      terms: [...termRows("query", queries), ...termRows("page", pages)],
    });
  } catch (error) {
    console.error("[bing] sync failed", { projectId, error: String(error) });
    await BingRepository.markSyncFailed(projectId, failureMessage(error));
  }
}

/** Sync when the project was never synced or its copy is a day old. */
async function syncIfStale(
  projectId: string,
  syncedAt: string | null,
  now: Date = new Date(),
): Promise<void> {
  if (syncedAt && now.getTime() - Date.parse(syncedAt) < STALE_AFTER_MS) {
    return;
  }
  await syncProject(projectId);
}

/** The daily cron: every connected project, one after another. */
async function syncAllConnectedProjects(): Promise<{ projects: number }> {
  const projectIds = await BingRepository.listConnectedProjectIds();
  for (const projectId of projectIds) await syncProject(projectId);
  return { projects: projectIds.length };
}

export const BingSyncService = {
  syncProject,
  syncIfStale,
  syncAllConnectedProjects,
};
