import { and, count, eq, gte, lt, lte, max, min, sql, sum } from "drizzle-orm";
import { db } from "@/db";
import { runBatch } from "@/db/runBatch";
import { hubCtaClicks, hubSignups, hubTrafficDaily } from "@/db/schema";
import { chunkForInsert } from "../hubDb";
import { NO_CLICK_PREFIX } from "./attribution";
import type { TrafficDailyRow } from "./trafficRows";

// Seenly growth hub, Traffic (fork feature, see FORK-CHANGES.md): visits per
// page and channel, CTA clicks and signups. Scoped by project_id; callers
// authorize it.

export type CtaClickRow = {
  clickId: string;
  clickedAt: string;
  path: string;
  landingPath: string | null;
  placement: string | null;
  channel: string | null;
  source: string | null;
};

export type SignupRow = { clickId: string; createdAt: string };

/** Replaces the days `start`..`end` with `rows`, in one batch. */
async function replaceTraffic(
  projectId: string,
  start: string,
  end: string,
  rows: TrafficDailyRow[],
): Promise<void> {
  await runBatch((tx) => [
    tx
      .delete(hubTrafficDaily)
      .where(
        and(
          eq(hubTrafficDaily.projectId, projectId),
          gte(hubTrafficDaily.date, start),
          lte(hubTrafficDaily.date, end),
        ),
      ),
    ...chunkForInsert(rows, 7).map((chunk) =>
      tx
        .insert(hubTrafficDaily)
        .values(chunk.map((row) => ({ projectId, ...row }))),
    ),
  ]);
}

/** Keeps the earliest click per click_id: a later read of the same id
 *  only replaces it with an earlier one. */
async function upsertClicks(
  projectId: string,
  rows: CtaClickRow[],
): Promise<void> {
  if (rows.length === 0) return;
  await runBatch((tx) =>
    chunkForInsert(rows, 8).map((chunk) =>
      tx
        .insert(hubCtaClicks)
        .values(chunk.map((row) => ({ projectId, ...row })))
        .onConflictDoUpdate({
          target: [hubCtaClicks.projectId, hubCtaClicks.clickId],
          set: {
            clickedAt: sql`excluded.clicked_at`,
            path: sql`excluded.path`,
            landingPath: sql`excluded.landing_path`,
            placement: sql`excluded.placement`,
            channel: sql`excluded.channel`,
            source: sql`excluded.source`,
          },
          setWhere: sql`excluded.clicked_at < hub_cta_clicks.clicked_at`,
        }),
    ),
  );
}

/** Keeps the first account per click_id, as upsertClicks does. */
async function upsertSignups(
  projectId: string,
  rows: SignupRow[],
): Promise<void> {
  if (rows.length === 0) return;
  await runBatch((tx) =>
    chunkForInsert(rows, 3).map((chunk) =>
      tx
        .insert(hubSignups)
        .values(chunk.map((row) => ({ projectId, ...row })))
        .onConflictDoUpdate({
          target: [hubSignups.projectId, hubSignups.clickId],
          set: { createdAt: sql`excluded.created_at` },
          setWhere: sql`excluded.created_at < hub_signups.created_at`,
        }),
    ),
  );
}

const inDays = (projectId: string, start: string, end: string) =>
  and(
    eq(hubTrafficDaily.projectId, projectId),
    gte(hubTrafficDaily.date, start),
    lte(hubTrafficDaily.date, end),
  );

/** Sessions per day and channel. */
async function dailyByChannel(projectId: string, start: string, end: string) {
  const rows = await db
    .select({
      date: hubTrafficDaily.date,
      channel: hubTrafficDaily.channel,
      sessions: sum(hubTrafficDaily.sessions),
    })
    .from(hubTrafficDaily)
    .where(inDays(projectId, start, end))
    .groupBy(hubTrafficDaily.date, hubTrafficDaily.channel);
  return rows.map((row) => ({
    date: row.date,
    channel: row.channel,
    sessions: Number(row.sessions ?? 0),
  }));
}

/** Sessions per landing page, channel and source. */
async function pagesByChannel(projectId: string, start: string, end: string) {
  const rows = await db
    .select({
      path: hubTrafficDaily.path,
      channel: hubTrafficDaily.channel,
      source: hubTrafficDaily.source,
      sessions: sum(hubTrafficDaily.sessions),
    })
    .from(hubTrafficDaily)
    .where(inDays(projectId, start, end))
    .groupBy(
      hubTrafficDaily.path,
      hubTrafficDaily.channel,
      hubTrafficDaily.source,
    );
  return rows.map((row) => ({
    path: row.path,
    channel: row.channel,
    source: row.source,
    sessions: Number(row.sessions ?? 0),
  }));
}

/** Sessions per source within one channel (which AI assistants). */
async function sourcesInChannel(
  projectId: string,
  channel: string,
  start: string,
  end: string,
) {
  const rows = await db
    .select({
      source: hubTrafficDaily.source,
      sessions: sum(hubTrafficDaily.sessions),
    })
    .from(hubTrafficDaily)
    .where(
      and(inDays(projectId, start, end), eq(hubTrafficDaily.channel, channel)),
    )
    .groupBy(hubTrafficDaily.source);
  return rows.map((row) => ({
    source: row.source,
    sessions: Number(row.sessions ?? 0),
  }));
}

/** CTA clicks from `from` (inclusive) to `to` (exclusive), counted per
 *  page clicked on, landing page, entry channel and source. */
async function clickCounts(projectId: string, from: string, to: string) {
  const rows = await db
    .select({
      path: hubCtaClicks.path,
      landingPath: hubCtaClicks.landingPath,
      channel: hubCtaClicks.channel,
      source: hubCtaClicks.source,
      clicks: count(),
    })
    .from(hubCtaClicks)
    .where(
      and(
        eq(hubCtaClicks.projectId, projectId),
        gte(hubCtaClicks.clickedAt, from),
        lt(hubCtaClicks.clickedAt, to),
      ),
    )
    .groupBy(
      hubCtaClicks.path,
      hubCtaClicks.landingPath,
      hubCtaClicks.channel,
      hubCtaClicks.source,
    );
  return rows.map((row) => ({ ...row, clicks: Number(row.clicks) }));
}

/** Signups from `from` (inclusive) to `to` (exclusive), each with the click
 *  of the same click_id when one was seen. */
async function signupsWithClicks(projectId: string, from: string, to: string) {
  return db
    .select({
      clickId: hubSignups.clickId,
      createdAt: hubSignups.createdAt,
      clickedAt: hubCtaClicks.clickedAt,
      path: hubCtaClicks.path,
      landingPath: hubCtaClicks.landingPath,
      channel: hubCtaClicks.channel,
      source: hubCtaClicks.source,
    })
    .from(hubSignups)
    .leftJoin(
      hubCtaClicks,
      and(
        eq(hubCtaClicks.projectId, hubSignups.projectId),
        eq(hubCtaClicks.clickId, hubSignups.clickId),
      ),
    )
    .where(
      and(
        eq(hubSignups.projectId, projectId),
        gte(hubSignups.createdAt, from),
        lt(hubSignups.createdAt, to),
      ),
    );
}

/** Clicks and signups ever stored: whether the site sends click_id and
 *  the app account_created at all. */
async function countsEver(projectId: string) {
  const [clicks, signups] = await Promise.all([
    db
      .select({ rows: count() })
      .from(hubCtaClicks)
      .where(eq(hubCtaClicks.projectId, projectId)),
    db
      .select({ rows: count() })
      .from(hubSignups)
      .where(eq(hubSignups.projectId, projectId)),
  ]);
  return {
    clicks: Number(clicks[0]?.rows ?? 0),
    signups: Number(signups[0]?.rows ?? 0),
  };
}

/** What the Attribution card shows: clicks and signups with a click_id
 *  from `from` (inclusive) to `to` (exclusive), signups without one, and
 *  when each was last seen at all. */
async function attributionCounts(projectId: string, from: string, to: string) {
  const withClickId = sql`${hubSignups.clickId} NOT LIKE ${`${NO_CLICK_PREFIX}%`}`;
  const inRange = (column: typeof hubSignups.createdAt) =>
    sql`CASE WHEN ${column} >= ${from} AND ${column} < ${to} THEN 1 ELSE 0 END`;
  const [clicks, signups] = await Promise.all([
    db
      .select({
        count: sum(
          sql`CASE WHEN ${hubCtaClicks.clickedAt} >= ${from} AND ${hubCtaClicks.clickedAt} < ${to} THEN 1 ELSE 0 END`,
        ),
        lastAt: max(hubCtaClicks.clickedAt),
      })
      .from(hubCtaClicks)
      .where(eq(hubCtaClicks.projectId, projectId)),
    db
      .select({
        withClickId: sum(
          sql`CASE WHEN ${withClickId} THEN ${inRange(hubSignups.createdAt)} ELSE 0 END`,
        ),
        withoutClickId: sum(
          sql`CASE WHEN ${withClickId} THEN 0 ELSE ${inRange(hubSignups.createdAt)} END`,
        ),
        lastAt: max(
          sql<string>`CASE WHEN ${withClickId} THEN ${hubSignups.createdAt} END`,
        ),
      })
      .from(hubSignups)
      .where(eq(hubSignups.projectId, projectId)),
  ]);
  return {
    clicks: {
      count: Number(clicks[0]?.count ?? 0),
      lastAt: clicks[0]?.lastAt ?? null,
    },
    signups: {
      withClickId: Number(signups[0]?.withClickId ?? 0),
      withoutClickId: Number(signups[0]?.withoutClickId ?? 0),
      lastAt: signups[0]?.lastAt ?? null,
    },
  };
}

/** The first stored day of visits; null before the first sync. */
async function firstDate(projectId: string): Promise<string | null> {
  const [row] = await db
    .select({ first: min(hubTrafficDaily.date) })
    .from(hubTrafficDaily)
    .where(eq(hubTrafficDaily.projectId, projectId));
  return row?.first ?? null;
}

export const TrafficRepository = {
  attributionCounts,
  countsEver,
  firstDate,
  replaceTraffic,
  upsertClicks,
  upsertSignups,
  dailyByChannel,
  pagesByChannel,
  sourcesInChannel,
  clickCounts,
  signupsWithClicks,
} as const;
