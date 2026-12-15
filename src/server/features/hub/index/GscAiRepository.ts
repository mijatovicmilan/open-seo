import { and, asc, eq, gte, lte, sql } from "drizzle-orm";
import { db } from "@/db";
import { runBatch } from "@/db/runBatch";
import { hubGscAiDailyPages, hubGscAiDailyTotals } from "@/db/schema";
import type { GSC_AI_SEARCH_TYPES } from "@/shared/hubEnums";
import { chunkForInsert } from "../hubDb";

// Seenly growth hub, Index (fork feature, see FORK-CHANGES.md): Search
// Console's generativeAi scope per day, site-wide and per page. Scoped by
// project_id; callers authorize it.

export type GscAiSearchType = (typeof GSC_AI_SEARCH_TYPES)[number];
type Range = { start: string; end: string };
export type AiDayRow = { date: string; clicks: number; impressions: number };
export type AiPageDayRow = AiDayRow & { path: string };

// Postgres returns sum() as a string.
const num = (value: unknown) => Number(value ?? 0);

/** Replaces one search type's days in each range with what Google sent. */
async function replaceDays(input: {
  projectId: string;
  searchType: GscAiSearchType;
  totals: { range: Range; rows: AiDayRow[] } | null;
  pages: { range: Range; rows: AiPageDayRow[] }[];
}): Promise<void> {
  const { projectId, searchType } = input;
  const totals = (input.totals?.rows ?? []).map((row) => ({
    projectId,
    searchType,
    ...row,
  }));
  const pages = input.pages.flatMap((part) =>
    part.rows.map((row) => ({ projectId, searchType, ...row })),
  );
  const t = hubGscAiDailyTotals;
  const p = hubGscAiDailyPages;
  await runBatch((tx) => [
    ...(input.totals
      ? [
          tx
            .delete(t)
            .where(
              and(
                eq(t.projectId, projectId),
                eq(t.searchType, searchType),
                gte(t.date, input.totals.range.start),
                lte(t.date, input.totals.range.end),
              ),
            ),
        ]
      : []),
    ...input.pages.map((part) =>
      tx
        .delete(p)
        .where(
          and(
            eq(p.projectId, projectId),
            eq(p.searchType, searchType),
            gte(p.date, part.range.start),
            lte(p.date, part.range.end),
          ),
        ),
    ),
    ...chunkForInsert(totals, 5).map((chunk) => tx.insert(t).values(chunk)),
    ...chunkForInsert(pages, 6).map((chunk) => tx.insert(p).values(chunk)),
  ]);
}

/** Clicks and impressions per day, all AI surfaces together. */
async function listDays(projectId: string, range: Range): Promise<AiDayRow[]> {
  const t = hubGscAiDailyTotals;
  const rows = await db
    .select({
      date: t.date,
      clicks: sql`sum(${t.clicks})`,
      impressions: sql`sum(${t.impressions})`,
    })
    .from(t)
    .where(
      and(
        eq(t.projectId, projectId),
        gte(t.date, range.start),
        lte(t.date, range.end),
      ),
    )
    .groupBy(t.date)
    .orderBy(asc(t.date));
  return rows.map((row) => ({
    date: row.date,
    clicks: num(row.clicks),
    impressions: num(row.impressions),
  }));
}

/** Clicks and impressions per AI surface over the range. */
async function listSurfaces(projectId: string, range: Range) {
  const t = hubGscAiDailyTotals;
  const rows = await db
    .select({
      searchType: t.searchType,
      clicks: sql`sum(${t.clicks})`,
      impressions: sql`sum(${t.impressions})`,
    })
    .from(t)
    .where(
      and(
        eq(t.projectId, projectId),
        gte(t.date, range.start),
        lte(t.date, range.end),
      ),
    )
    .groupBy(t.searchType);
  return rows.map((row) => ({
    searchType: row.searchType,
    clicks: num(row.clicks),
    impressions: num(row.impressions),
  }));
}

/** Clicks and impressions per page over the range, all surfaces. */
async function listPages(projectId: string, range: Range) {
  const p = hubGscAiDailyPages;
  const rows = await db
    .select({
      path: p.path,
      clicks: sql`sum(${p.clicks})`,
      impressions: sql`sum(${p.impressions})`,
    })
    .from(p)
    .where(
      and(
        eq(p.projectId, projectId),
        gte(p.date, range.start),
        lte(p.date, range.end),
      ),
    )
    .groupBy(p.path);
  return rows.map((row) => ({
    path: row.path,
    clicks: num(row.clicks),
    impressions: num(row.impressions),
  }));
}

export const GscAiRepository = {
  replaceDays,
  listDays,
  listSurfaces,
  listPages,
} as const;
