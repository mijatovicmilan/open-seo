import { and, desc, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { runBatch } from "@/db/runBatch";
import { hubInsights } from "@/db/schema";
import { chunkForInsert } from "../hubDb";
import type { InsightPlan } from "./insightLifecycle";
import type { InsightCandidate, InsightStatus } from "./insightRules";

// Seenly growth hub, Discovery (fork feature, see FORK-CHANGES.md): the
// inbox's rows in hub_insights, one per project and stable key. Scoped by
// project_id; callers authorize it.

export type InsightRow = typeof hubInsights.$inferSelect;

async function list(projectId: string): Promise<InsightRow[]> {
  return db
    .select()
    .from(hubInsights)
    .where(eq(hubInsights.projectId, projectId))
    .orderBy(desc(hubInsights.lastSeenAt));
}

const fields = (candidate: InsightCandidate) => ({
  kind: candidate.kind,
  path: candidate.path,
  title: candidate.title,
  body: candidate.body,
  severity: candidate.severity,
  evidence: JSON.stringify(candidate.evidence),
  value: candidate.value,
  effort: candidate.effort,
});

/** Writes one run's plan at `nowIso`, in one batch. */
async function applyPlan(
  projectId: string,
  plan: InsightPlan,
  nowIso: string,
): Promise<void> {
  if (plan.insert.length + plan.update.length + plan.clear.length === 0) {
    return;
  }
  await runBatch((tx) => [
    ...plan.insert.map((candidate) =>
      tx.insert(hubInsights).values({
        id: crypto.randomUUID(),
        projectId,
        key: candidate.key,
        ...fields(candidate),
        status: "new",
        firstSeenAt: nowIso,
        lastSeenAt: nowIso,
      }),
    ),
    ...plan.update.map(({ id, candidate, reopen }) =>
      tx
        .update(hubInsights)
        .set({
          ...fields(candidate),
          lastSeenAt: nowIso,
          clearedAt: null,
          ...(reopen
            ? {
                status: "new" as const,
                firstSeenAt: nowIso,
                snoozedUntil: null,
                statusChangedAt: nowIso,
              }
            : {}),
        })
        .where(
          and(eq(hubInsights.projectId, projectId), eq(hubInsights.id, id)),
        ),
    ),
    ...chunkForInsert(plan.clear, 2).map((ids) =>
      tx
        .update(hubInsights)
        .set({ clearedAt: nowIso })
        .where(
          and(
            eq(hubInsights.projectId, projectId),
            inArray(hubInsights.id, ids),
          ),
        ),
    ),
  ]);
}

/** The owner's choice on one insight. False when it is not this project's. */
async function setStatus(
  projectId: string,
  id: string,
  patch: {
    status: InsightStatus;
    snoozedUntil: string | null;
    dismissReason: string | null;
    nowIso: string;
  },
): Promise<boolean> {
  const rows = await db
    .update(hubInsights)
    .set({
      status: patch.status,
      snoozedUntil: patch.snoozedUntil,
      dismissReason: patch.dismissReason,
      statusChangedAt: patch.nowIso,
    })
    .where(and(eq(hubInsights.projectId, projectId), eq(hubInsights.id, id)))
    .returning({ id: hubInsights.id });
  return rows.length > 0;
}

/** Marks the given new insights seen (the owner opened the inbox). */
async function markSeen(
  projectId: string,
  ids: readonly string[],
  nowIso: string,
): Promise<void> {
  if (ids.length === 0) return;
  await db
    .update(hubInsights)
    .set({ status: "seen", statusChangedAt: nowIso })
    .where(
      and(
        eq(hubInsights.projectId, projectId),
        eq(hubInsights.status, "new"),
        inArray(hubInsights.id, [...ids].slice(0, 90)),
      ),
    );
}

export const InsightsRepository = {
  list,
  applyPlan,
  setStatus,
  markSeen,
} as const;
