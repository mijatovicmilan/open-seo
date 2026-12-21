import { and, count, eq, gte, isNotNull, lt, lte, sum } from "drizzle-orm";
import { db } from "@/db";
import {
  hubCtaClicks,
  hubTrafficDaily,
  hubTrafficDimsDaily,
} from "@/db/schema";
import type { TrafficDimension } from "../breakdowns/BreakdownsRepository";

// Seenly growth hub, Traffic (fork feature, see FORK-CHANGES.md): the
// Traffic screen's extra reads: visits per day from the breakdowns (all
// visitors, or one country's), sessions per channel and source, and CTA
// clicks per placement. Scoped by project_id; callers authorize it.

/** Sessions and visitors per day for one dimension, summed over its
 *  values, or for one value of it; of every channel or of one. Days
 *  without a row are left out. */
async function dimDaily(
  projectId: string,
  of: {
    dimension: TrafficDimension;
    value: string | null;
    channel: string | null;
  },
  start: string,
  end: string,
) {
  const { dimension, value, channel } = of;
  const t = hubTrafficDimsDaily;
  const rows = await db
    .select({
      date: t.date,
      sessions: sum(t.sessions),
      visitors: sum(t.visitors),
    })
    .from(t)
    .where(
      and(
        eq(t.projectId, projectId),
        eq(t.dimension, dimension),
        value === null ? undefined : eq(t.value, value),
        channel === null ? undefined : eq(t.channel, channel),
        gte(t.date, start),
        lte(t.date, end),
      ),
    )
    .groupBy(t.date);
  return rows.map((row) => ({
    date: row.date,
    sessions: Number(row.sessions ?? 0),
    visitors: Number(row.visitors ?? 0),
  }));
}

/** Sessions per channel and source (operator id, "" for none). */
async function sourcesByChannel(projectId: string, start: string, end: string) {
  const t = hubTrafficDaily;
  const rows = await db
    .select({
      channel: t.channel,
      source: t.source,
      sessions: sum(t.sessions),
    })
    .from(t)
    .where(
      and(eq(t.projectId, projectId), gte(t.date, start), lte(t.date, end)),
    )
    .groupBy(t.channel, t.source);
  return rows.map((row) => ({
    channel: row.channel,
    source: row.source,
    sessions: Number(row.sessions ?? 0),
  }));
}

/** Sessions per channel of one dimension's value (a country) over a
 *  range. */
async function dimChannels(
  projectId: string,
  dimension: TrafficDimension,
  value: string,
  start: string,
  end: string,
) {
  const t = hubTrafficDimsDaily;
  const rows = await db
    .select({ channel: t.channel, sessions: sum(t.sessions) })
    .from(t)
    .where(
      and(
        eq(t.projectId, projectId),
        eq(t.dimension, dimension),
        eq(t.value, value),
        gte(t.date, start),
        lte(t.date, end),
      ),
    )
    .groupBy(t.channel);
  return rows.map((row) => ({
    channel: row.channel,
    sessions: Number(row.sessions ?? 0),
  }));
}

/** CTA clicks from `from` (inclusive) to `to` (exclusive) per placement,
 *  of every entry channel or of one; clicks without one are left out. */
async function placementClicks(
  projectId: string,
  from: string,
  to: string,
  channel: string | null = null,
) {
  const t = hubCtaClicks;
  const rows = await db
    .select({ placement: t.placement, clicks: count() })
    .from(t)
    .where(
      and(
        eq(t.projectId, projectId),
        gte(t.clickedAt, from),
        lt(t.clickedAt, to),
        isNotNull(t.placement),
        channel === null ? undefined : eq(t.channel, channel),
      ),
    )
    .groupBy(t.placement);
  return rows.flatMap((row) =>
    row.placement
      ? [{ placement: row.placement, clicks: Number(row.clicks) }]
      : [],
  );
}

export const TrafficDetailRepository = {
  dimDaily,
  dimChannels,
  sourcesByChannel,
  placementClicks,
} as const;
