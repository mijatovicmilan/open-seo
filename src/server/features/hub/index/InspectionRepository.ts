import {
  and,
  asc,
  count,
  desc,
  eq,
  exists,
  gte,
  isNotNull,
  isNull,
  lt,
  lte,
  max,
  min,
  notExists,
  or,
} from "drizzle-orm";
import { db } from "@/db";
import { runBatch } from "@/db/runBatch";
import {
  hubSitePages,
  hubUrlInspectionQueue,
  hubUrlInspections,
} from "@/db/schema";
import { chunkForInsert } from "../hubDb";

// Seenly growth hub, Index (fork feature, see FORK-CHANGES.md): the URL
// Inspection queue (one row per page, its next check in due_at) and the
// history of Google's answers. Scoped by project_id; callers authorize it.

const q = hubUrlInspectionQueue;
const ins = hubUrlInspections;

export type InspectionRow = typeof hubUrlInspections.$inferSelect;
export type QueueRow = typeof hubUrlInspectionQueue.$inferSelect;

/** Queues every live site page that is not queued yet, due at once;
 *  pages that left the site (removed from the sitemap) leave the queue
 *  unless someone asked for them. */
async function syncQueue(projectId: string, nowIso: string): Promise<void> {
  const missing = await db
    .select({ path: hubSitePages.path, url: hubSitePages.url })
    .from(hubSitePages)
    .where(
      and(
        eq(hubSitePages.projectId, projectId),
        isNull(hubSitePages.removedAt),
        notExists(
          db
            .select({ path: q.path })
            .from(q)
            .where(
              and(eq(q.projectId, projectId), eq(q.path, hubSitePages.path)),
            ),
        ),
      ),
    );
  const rows = missing.map((page) => ({
    projectId,
    path: page.path,
    url: page.url,
    priority: 1,
    reason: "new page",
    enqueuedAt: nowIso,
    dueAt: nowIso,
    attempts: 0,
  }));
  const removed = db
    .select({ path: hubSitePages.path })
    .from(hubSitePages)
    .where(
      and(
        eq(hubSitePages.projectId, projectId),
        eq(hubSitePages.path, q.path),
        isNotNull(hubSitePages.removedAt),
      ),
    );
  await runBatch((tx) => [
    ...chunkForInsert(rows, 8).map((chunk) =>
      tx.insert(q).values(chunk).onConflictDoNothing(),
    ),
    tx
      .delete(q)
      .where(
        and(
          eq(q.projectId, projectId),
          or(
            isNull(q.reason),
            eq(q.reason, "new page"),
            eq(q.reason, "recheck"),
          ),
          exists(removed),
        ),
      ),
  ]);
}

/** Pages due now, highest priority and longest waiting first. */
async function listDue(
  projectId: string,
  nowIso: string,
  limit: number,
): Promise<QueueRow[]> {
  return db
    .select()
    .from(q)
    .where(and(eq(q.projectId, projectId), lte(q.dueAt, nowIso)))
    .orderBy(desc(q.priority), asc(q.dueAt))
    .limit(limit);
}

/** Inspections made since `sinceIso`: the rolling day's quota use. */
async function countSince(
  projectId: string,
  sinceIso: string,
): Promise<number> {
  const [row] = await db
    .select({ total: count() })
    .from(ins)
    .where(and(eq(ins.projectId, projectId), gte(ins.inspectedAt, sinceIso)));
  return Number(row?.total ?? 0);
}

/** How many pages wait, how many are due, and the next due time. */
async function queueStatus(projectId: string, nowIso: string) {
  const [[all], [due]] = await Promise.all([
    db
      .select({ total: count(), next: min(q.dueAt) })
      .from(q)
      .where(eq(q.projectId, projectId)),
    db
      .select({ total: count() })
      .from(q)
      .where(and(eq(q.projectId, projectId), lte(q.dueAt, nowIso))),
  ]);
  return {
    queued: Number(all?.total ?? 0),
    due: Number(due?.total ?? 0),
    nextDueAt: all?.next ?? null,
  };
}

/** One page's inspection, or why it failed, and its next check. */
type Outcome = {
  path: string;
  inspection?: Omit<InspectionRow, "projectId" | "path">;
  error?: string;
  attempts?: number;
  nextDueAt: string;
};

/** Stores the answers and schedules each page's next check. */
async function record(projectId: string, outcomes: Outcome[]): Promise<void> {
  const inspections = outcomes.flatMap((outcome) =>
    outcome.inspection
      ? [{ projectId, path: outcome.path, ...outcome.inspection }]
      : [],
  );
  await runBatch((tx) => [
    ...chunkForInsert(inspections, 14).map((chunk) =>
      tx.insert(ins).values(chunk).onConflictDoNothing(),
    ),
    ...outcomes.map((outcome) =>
      tx
        .update(q)
        .set(
          outcome.inspection
            ? {
                dueAt: outcome.nextDueAt,
                attempts: 0,
                lastError: null,
                priority: 0,
                reason: "recheck",
              }
            : {
                dueAt: outcome.nextDueAt,
                attempts: outcome.attempts ?? 1,
                lastError: (outcome.error ?? "Inspection failed").slice(0, 500),
              },
        )
        .where(and(eq(q.projectId, projectId), eq(q.path, outcome.path))),
    ),
  ]);
}

/** Puts one page at the front of the queue. */
async function requeue(input: {
  projectId: string;
  path: string;
  url: string;
  nowIso: string;
}): Promise<void> {
  await db
    .insert(q)
    .values({
      projectId: input.projectId,
      path: input.path,
      url: input.url,
      priority: 10,
      reason: "manual",
      enqueuedAt: input.nowIso,
      dueAt: input.nowIso,
      attempts: 0,
    })
    .onConflictDoUpdate({
      target: [q.projectId, q.path],
      set: { priority: 10, reason: "manual", dueAt: input.nowIso },
    });
}

/** Each page's newest inspection. */
async function listLatest(projectId: string): Promise<InspectionRow[]> {
  const latest = db
    .select({ path: ins.path, at: max(ins.inspectedAt).as("latest_at") })
    .from(ins)
    .where(eq(ins.projectId, projectId))
    .groupBy(ins.path)
    .as("latest");
  const rows = await db
    .select({ row: ins })
    .from(ins)
    .innerJoin(
      latest,
      and(eq(ins.path, latest.path), eq(ins.inspectedAt, latest.at)),
    )
    .where(eq(ins.projectId, projectId));
  return rows.map((entry) => entry.row);
}

/** The answers the index history replays, oldest first: each page's
 *  newest answer before `since` (a UTC day), then every answer from it on.
 *  Older answers are kept but would not change any day shown. */
async function listHistory(projectId: string, since: string) {
  const columns = {
    path: ins.path,
    inspectedAt: ins.inspectedAt,
    verdict: ins.verdict,
    coverageState: ins.coverageState,
    indexingState: ins.indexingState,
    pageFetchState: ins.pageFetchState,
  };
  const before = db
    .select({ path: ins.path, at: max(ins.inspectedAt).as("before_at") })
    .from(ins)
    .where(and(eq(ins.projectId, projectId), lt(ins.inspectedAt, since)))
    .groupBy(ins.path)
    .as("before");
  const [baseline, recent] = await Promise.all([
    db
      .select(columns)
      .from(ins)
      .innerJoin(
        before,
        and(eq(ins.path, before.path), eq(ins.inspectedAt, before.at)),
      )
      .where(eq(ins.projectId, projectId))
      .orderBy(asc(ins.inspectedAt)),
    db
      .select(columns)
      .from(ins)
      .where(and(eq(ins.projectId, projectId), gte(ins.inspectedAt, since)))
      .orderBy(asc(ins.inspectedAt)),
  ]);
  return [...baseline, ...recent];
}

/** The queue, for each page's next check and last error. */
async function listQueue(projectId: string): Promise<QueueRow[]> {
  return db.select().from(q).where(eq(q.projectId, projectId));
}

/** The site's live pages (from the sitemap or seen by another source). */
async function listSitePages(projectId: string) {
  return db
    .select({
      path: hubSitePages.path,
      url: hubSitePages.url,
      inSitemap: hubSitePages.inSitemap,
    })
    .from(hubSitePages)
    .where(
      and(
        eq(hubSitePages.projectId, projectId),
        isNull(hubSitePages.removedAt),
      ),
    );
}

export const InspectionRepository = {
  listSitePages,
  syncQueue,
  listDue,
  countSince,
  queueStatus,
  record,
  requeue,
  listLatest,
  listHistory,
  listQueue,
} as const;
