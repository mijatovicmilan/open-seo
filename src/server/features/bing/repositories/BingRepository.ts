import { and, asc, count, desc, eq, gt, gte, lte, min, sql } from "drizzle-orm";
import { db } from "@/db";
import { runBatch } from "@/db/runBatch";
import {
  bingConnections,
  bingCredentials,
  bingDailyTerms,
  bingDailyTotals,
  projects,
} from "@/db/schema";

// Fork addition (FORK-CHANGES.md). Credentials are scoped by
// organization_id and connections by project_id; callers authorize both.

type CredentialRow = typeof bingCredentials.$inferSelect;

async function getConnection(projectId: string) {
  const rows = await db
    .select({
      siteUrl: bingConnections.siteUrl,
      syncedAt: bingConnections.syncedAt,
      syncError: bingConnections.syncError,
      credential: bingCredentials,
    })
    .from(bingConnections)
    .innerJoin(
      bingCredentials,
      eq(bingCredentials.id, bingConnections.credentialId),
    )
    .where(eq(bingConnections.projectId, projectId))
    .limit(1);
  return rows[0] ?? null;
}

async function saveConnection(input: {
  projectId: string;
  credentialId: string;
  siteUrl: string;
}): Promise<void> {
  const values = {
    credentialId: input.credentialId,
    siteUrl: input.siteUrl,
    updatedAt: new Date().toISOString(),
  };
  await db
    .insert(bingConnections)
    .values({ projectId: input.projectId, ...values })
    .onConflictDoUpdate({ target: bingConnections.projectId, set: values });
}

async function deleteConnection(projectId: string): Promise<void> {
  await db
    .delete(bingConnections)
    .where(eq(bingConnections.projectId, projectId));
}

async function getCredential(
  organizationId: string,
  credentialId: string,
): Promise<CredentialRow | null> {
  const rows = await db
    .select()
    .from(bingCredentials)
    .where(
      and(
        eq(bingCredentials.organizationId, organizationId),
        eq(bingCredentials.id, credentialId),
      ),
    )
    .limit(1);
  return rows[0] ?? null;
}

/** The organization's keys (still encrypted), with how many of its
 *  projects use each. */
async function listCredentials(organizationId: string) {
  const [credentials, usage] = await Promise.all([
    db
      .select()
      .from(bingCredentials)
      .where(eq(bingCredentials.organizationId, organizationId))
      .orderBy(asc(bingCredentials.createdAt)),
    db
      .select({
        credentialId: bingConnections.credentialId,
        projects: count(),
      })
      .from(bingConnections)
      .innerJoin(projects, eq(projects.id, bingConnections.projectId))
      .where(eq(projects.organizationId, organizationId))
      .groupBy(bingConnections.credentialId),
  ]);
  return credentials.map((credential) => ({
    ...credential,
    projectCount:
      usage.find((row) => row.credentialId === credential.id)?.projects ?? 0,
  }));
}

async function insertCredential(input: {
  organizationId: string;
  encryptedKey: string;
  keyHint: string;
}): Promise<string> {
  const id = crypto.randomUUID();
  await db.insert(bingCredentials).values({ id, ...input });
  return id;
}

async function updateCredentialKey(input: {
  organizationId: string;
  credentialId: string;
  encryptedKey: string;
  keyHint: string;
}): Promise<void> {
  await db
    .update(bingCredentials)
    .set({
      encryptedKey: input.encryptedKey,
      keyHint: input.keyHint,
      updatedAt: new Date().toISOString(),
    })
    .where(
      and(
        eq(bingCredentials.organizationId, input.organizationId),
        eq(bingCredentials.id, input.credentialId),
      ),
    );
}

async function deleteCredential(
  organizationId: string,
  credentialId: string,
): Promise<void> {
  await db
    .delete(bingCredentials)
    .where(
      and(
        eq(bingCredentials.organizationId, organizationId),
        eq(bingCredentials.id, credentialId),
      ),
    );
}

type Range = { start: string; end: string };
type TermKind = "query" | "page";
type DayRow = { date: string; clicks: number; impressions: number };
type TermRow = DayRow & { kind: TermKind; term: string; position: number };

// D1 allows 100 bound parameters per statement: 4 columns x 25 rows, 7
// columns x 14 rows.
const TOTALS_PER_INSERT = 25;
const TERMS_PER_INSERT = 14;

function chunk<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    out.push(items.slice(i, i + size));
  }
  return out;
}

function span(rows: Array<{ date: string }>): Range | null {
  if (rows.length === 0) return null;
  const dates = rows.map((row) => row.date);
  return {
    start: dates.reduce((a, b) => (a < b ? a : b)),
    end: dates.reduce((a, b) => (a > b ? a : b)),
  };
}

// Postgres returns sum() of integers as strings.
const num = (value: unknown) => Number(value ?? 0);

/** Replace the days Bing returned (older stored days stay) and stamp the
 *  connection as synced. */
async function writeSync(input: {
  projectId: string;
  totals: DayRow[];
  terms: TermRow[];
}): Promise<void> {
  const { projectId } = input;
  const totalsSpan = span(input.totals);
  const termSpans = (["query", "page"] as const).map((kind) => ({
    kind,
    range: span(input.terms.filter((row) => row.kind === kind)),
  }));
  await runBatch((tx) => [
    ...(totalsSpan
      ? [
          tx
            .delete(bingDailyTotals)
            .where(
              and(
                eq(bingDailyTotals.projectId, projectId),
                gte(bingDailyTotals.date, totalsSpan.start),
                lte(bingDailyTotals.date, totalsSpan.end),
              ),
            ),
        ]
      : []),
    ...termSpans.flatMap(({ kind, range }) =>
      range
        ? [
            tx
              .delete(bingDailyTerms)
              .where(
                and(
                  eq(bingDailyTerms.projectId, projectId),
                  eq(bingDailyTerms.kind, kind),
                  gte(bingDailyTerms.date, range.start),
                  lte(bingDailyTerms.date, range.end),
                ),
              ),
          ]
        : [],
    ),
    ...chunk(input.totals, TOTALS_PER_INSERT).map((rows) =>
      tx
        .insert(bingDailyTotals)
        .values(rows.map((row) => ({ projectId, ...row }))),
    ),
    ...chunk(input.terms, TERMS_PER_INSERT).map((rows) =>
      tx
        .insert(bingDailyTerms)
        .values(rows.map((row) => ({ projectId, ...row }))),
    ),
    tx
      .update(bingConnections)
      .set({ syncedAt: new Date().toISOString(), syncError: null })
      .where(eq(bingConnections.projectId, projectId)),
  ]);
}

async function markSyncFailed(projectId: string, message: string) {
  await db
    .update(bingConnections)
    .set({ syncedAt: new Date().toISOString(), syncError: message })
    .where(eq(bingConnections.projectId, projectId));
}

async function listConnectedProjectIds(): Promise<string[]> {
  const rows = await db
    .select({ projectId: bingConnections.projectId })
    .from(bingConnections);
  return rows.map((row) => row.projectId);
}

async function listDays(projectId: string, range: Range): Promise<DayRow[]> {
  return db
    .select({
      date: bingDailyTotals.date,
      clicks: bingDailyTotals.clicks,
      impressions: bingDailyTotals.impressions,
    })
    .from(bingDailyTotals)
    .where(
      and(
        eq(bingDailyTotals.projectId, projectId),
        gte(bingDailyTotals.date, range.start),
        lte(bingDailyTotals.date, range.end),
      ),
    )
    .orderBy(asc(bingDailyTotals.date));
}

/** The first stored day with Bing impressions. */
async function getFirstDataDay(projectId: string): Promise<string | null> {
  const rows = await db
    .select({ first: min(bingDailyTotals.date) })
    .from(bingDailyTotals)
    .where(
      and(
        eq(bingDailyTotals.projectId, projectId),
        gt(bingDailyTotals.impressions, 0),
      ),
    );
  return rows[0]?.first ?? null;
}

/** Per query or page sums over the range, most impressions first. */
async function aggregateTerms(
  projectId: string,
  kind: TermKind,
  range: Range,
  limit: number,
) {
  const t = bingDailyTerms;
  const impressions = sql`sum(${t.impressions})`;
  const rows = await db
    .select({
      term: t.term,
      clicks: sql`sum(${t.clicks})`,
      impressions,
      weighted: sql`sum(${t.position} * ${t.impressions})`,
    })
    .from(t)
    .where(
      and(
        eq(t.projectId, projectId),
        eq(t.kind, kind),
        gte(t.date, range.start),
        lte(t.date, range.end),
      ),
    )
    .groupBy(t.term)
    .orderBy(desc(impressions))
    .limit(limit);
  return rows.map((row) => {
    const shown = num(row.impressions);
    return {
      term: row.term,
      clicks: num(row.clicks),
      impressions: shown,
      position: shown > 0 ? num(row.weighted) / shown : null,
    };
  });
}

export const BingRepository = {
  writeSync,
  markSyncFailed,
  listConnectedProjectIds,
  listDays,
  getFirstDataDay,
  aggregateTerms,
  getConnection,
  saveConnection,
  deleteConnection,
  getCredential,
  listCredentials,
  insertCredential,
  updateCredentialKey,
  deleteCredential,
};
