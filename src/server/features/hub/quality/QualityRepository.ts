import {
  and,
  asc,
  desc,
  eq,
  gte,
  inArray,
  lt,
  notInArray,
  sql,
} from "drizzle-orm";
import { db } from "@/db";
import { runBatch } from "@/db/runBatch";
import {
  hubAnnotations,
  hubCruxHistory,
  hubSentryIssues,
  hubTrafficDaily,
} from "@/db/schema";
import { chunkForInsert } from "../hubDb";
import { OFF_SITE_SOURCES } from "./annotationScope";

// Seenly growth hub, area F (Quality): Chrome UX Report history, Sentry
// issues and the chart annotations, keyed by project_id. Callers authorize
// the project.

export type CruxHistoryRow = typeof hubCruxHistory.$inferSelect;
export type SentryIssueRow = typeof hubSentryIssues.$inferSelect;
export type AnnotationRow = typeof hubAnnotations.$inferSelect;
export type AnnotationInput = Omit<AnnotationRow, "id">;

async function upsertCrux(rows: readonly CruxHistoryRow[]): Promise<void> {
  if (rows.length === 0) return;
  await runBatch((tx) =>
    chunkForInsert(rows, 8).map((chunk) =>
      tx
        .insert(hubCruxHistory)
        .values(chunk)
        .onConflictDoUpdate({
          target: [
            hubCruxHistory.projectId,
            hubCruxHistory.path,
            hubCruxHistory.formFactor,
            hubCruxHistory.periodEnd,
            hubCruxHistory.metric,
          ],
          set: {
            p75: sql`excluded.p75`,
            good: sql`excluded.good`,
            poor: sql`excluded.poor`,
          },
        }),
    ),
  );
}

async function listCrux(projectId: string): Promise<CruxHistoryRow[]> {
  return db
    .select()
    .from(hubCruxHistory)
    .where(eq(hubCruxHistory.projectId, projectId))
    .orderBy(asc(hubCruxHistory.path), asc(hubCruxHistory.periodEnd));
}

/** The pages with the most sessions since `sinceDate` (area C's traffic). */
async function topLandingPaths(
  projectId: string,
  sinceDate: string,
  limit: number,
): Promise<string[]> {
  const sessions = sql<number>`sum(${hubTrafficDaily.sessions})`;
  const rows = await db
    .select({ path: hubTrafficDaily.path, sessions })
    .from(hubTrafficDaily)
    .where(
      and(
        eq(hubTrafficDaily.projectId, projectId),
        gte(hubTrafficDaily.date, sinceDate),
      ),
    )
    .groupBy(hubTrafficDaily.path)
    .orderBy(desc(sessions))
    .limit(limit);
  return rows.map((row) => row.path);
}

/** Issue ids already stored, with the details only a fuller read gives. */
async function knownSentryIssues(
  projectId: string,
): Promise<Map<string, { path: string | null; release: string | null }>> {
  const rows = await db
    .select({
      issueId: hubSentryIssues.issueId,
      path: hubSentryIssues.path,
      release: hubSentryIssues.release,
    })
    .from(hubSentryIssues)
    .where(eq(hubSentryIssues.projectId, projectId));
  return new Map(
    rows.map((row) => [row.issueId, { path: row.path, release: row.release }]),
  );
}

async function upsertSentryIssues(
  rows: readonly SentryIssueRow[],
): Promise<void> {
  if (rows.length === 0) return;
  await runBatch((tx) =>
    chunkForInsert(rows, 14).map((chunk) =>
      tx
        .insert(hubSentryIssues)
        .values(chunk)
        .onConflictDoUpdate({
          target: [hubSentryIssues.projectId, hubSentryIssues.issueId],
          set: {
            title: sql`excluded.title`,
            culprit: sql`excluded.culprit`,
            level: sql`excluded.level`,
            status: sql`excluded.status`,
            firstSeen: sql`excluded.first_seen`,
            lastSeen: sql`excluded.last_seen`,
            events: sql`excluded.events`,
            users: sql`excluded.users`,
            path: sql`excluded.path`,
            release: sql`excluded.release`,
            permalink: sql`excluded.permalink`,
            scope: sql`excluded.scope`,
          },
        }),
    ),
  );
}

/** Forgets issues not seen since `beforeIso`. */
async function pruneSentryIssues(
  projectId: string,
  beforeIso: string,
): Promise<void> {
  await db
    .delete(hubSentryIssues)
    .where(
      and(
        eq(hubSentryIssues.projectId, projectId),
        lt(hubSentryIssues.lastSeen, beforeIso),
      ),
    );
}

async function listSentryIssues(
  projectId: string,
  sinceIso: string,
  limit: number,
): Promise<SentryIssueRow[]> {
  return db
    .select()
    .from(hubSentryIssues)
    .where(
      and(
        eq(hubSentryIssues.projectId, projectId),
        gte(hubSentryIssues.lastSeen, sinceIso),
      ),
    )
    .orderBy(desc(hubSentryIssues.lastSeen))
    .limit(limit);
}

/** Issues first seen from `previousStart` (a YYYY-MM-DD day) on, per
 *  scope: those first seen from `currentStart` on, and those before it. */
async function countNewIssues(
  projectId: string,
  previousStart: string,
  currentStart: string,
) {
  const t = hubSentryIssues;
  const rows = await db
    .select({
      scope: t.scope,
      current: sql`sum(case when ${t.firstSeen} >= ${currentStart} then 1 else 0 end)`,
      previous: sql`sum(case when ${t.firstSeen} < ${currentStart} then 1 else 0 end)`,
    })
    .from(t)
    .where(
      and(
        eq(t.projectId, projectId),
        gte(t.firstSeen, previousStart),
        // An issue first seen in the range was last seen in it too: lets
        // the query use the last-seen index.
        gte(t.lastSeen, previousStart),
      ),
    )
    .groupBy(t.scope);
  return rows.map((row) => ({
    scope: row.scope,
    current: Number(row.current ?? 0),
    previous: Number(row.previous ?? 0),
  }));
}

type Executor = Parameters<Parameters<typeof runBatch>[0]>[0];

function insertAnnotations(tx: Executor, rows: readonly AnnotationInput[]) {
  const withIds = rows.map((row) => ({ id: crypto.randomUUID(), ...row }));
  return chunkForInsert(withIds, 12).map((chunk) =>
    tx
      .insert(hubAnnotations)
      .values(chunk)
      .onConflictDoUpdate({
        target: [
          hubAnnotations.projectId,
          hubAnnotations.source,
          hubAnnotations.externalId,
        ],
        set: {
          kind: sql`excluded.kind`,
          date: sql`excluded.date`,
          at: sql`excluded.at`,
          path: sql`excluded.path`,
          title: sql`excluded.title`,
          detail: sql`excluded.detail`,
          url: sql`excluded.url`,
          severity: sql`excluded.severity`,
        },
      }),
  );
}

/** Adds or updates annotations by (project, source, external id). */
async function upsertAnnotations(
  rows: readonly AnnotationInput[],
): Promise<void> {
  if (rows.length === 0) return;
  await runBatch((tx) => insertAnnotations(tx, rows));
}

/** Replaces one source's annotations of a kind (from `fromDate` on, or
 *  all of them) with `rows`, for marks that are recomputed each run. */
async function replaceAnnotations(
  scope: { projectId: string; source: string; kind: string; fromDate?: string },
  rows: readonly AnnotationInput[],
): Promise<void> {
  await runBatch((tx) => [
    tx
      .delete(hubAnnotations)
      .where(
        and(
          eq(hubAnnotations.projectId, scope.projectId),
          eq(hubAnnotations.source, scope.source),
          eq(hubAnnotations.kind, scope.kind),
          scope.fromDate ? gte(hubAnnotations.date, scope.fromDate) : undefined,
        ),
      ),
    ...insertAnnotations(tx, rows),
  ]);
}

/** Every annotation of these sources, for the Sentry run to move marks
 *  whose project changed scope. */
async function listAnnotationsOf(
  projectId: string,
  sources: readonly string[],
): Promise<AnnotationRow[]> {
  return db
    .select()
    .from(hubAnnotations)
    .where(
      and(
        eq(hubAnnotations.projectId, projectId),
        inArray(hubAnnotations.source, [...sources]),
      ),
    );
}

/** Removes one source's annotations by external id: marks that moved to
 *  another scope when a Sentry project's scope changed. */
async function deleteAnnotations(
  projectId: string,
  source: string,
  externalIds: readonly string[],
): Promise<void> {
  if (externalIds.length === 0) return;
  // Two bound parameters besides the ids.
  await runBatch((tx) =>
    chunkForInsert(externalIds, 2).map((ids) =>
      tx
        .delete(hubAnnotations)
        .where(
          and(
            eq(hubAnnotations.projectId, projectId),
            eq(hubAnnotations.source, source),
            inArray(hubAnnotations.externalId, ids),
          ),
        ),
    ),
  );
}

/** Annotations from `fromDate` on, newest first: every source's, or only
 *  the site's ("web" leaves the API's and the mobile app's out). */
async function listAnnotations(
  projectId: string,
  fromDate: string,
  limit: number,
  scope: "web" | "all",
): Promise<AnnotationRow[]> {
  return db
    .select()
    .from(hubAnnotations)
    .where(
      and(
        eq(hubAnnotations.projectId, projectId),
        gte(hubAnnotations.date, fromDate),
        scope === "web"
          ? notInArray(hubAnnotations.source, OFF_SITE_SOURCES)
          : undefined,
      ),
    )
    .orderBy(desc(hubAnnotations.date), desc(hubAnnotations.at))
    .limit(limit);
}

export const QualityRepository = {
  upsertCrux,
  listCrux,
  topLandingPaths,
  knownSentryIssues,
  upsertSentryIssues,
  pruneSentryIssues,
  listSentryIssues,
  countNewIssues,
  upsertAnnotations,
  replaceAnnotations,
  listAnnotationsOf,
  deleteAnnotations,
  listAnnotations,
} as const;
