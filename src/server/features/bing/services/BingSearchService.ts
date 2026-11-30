import { sort } from "remeda";
import { BingRepository } from "@/server/features/bing/repositories/BingRepository";
import { BingSyncService } from "@/server/features/bing/services/BingSyncService";
import { GscHistoryRepository } from "@/server/features/gsc-history/repositories/GscHistoryRepository";

// Fork addition (FORK-CHANGES.md): Bing's stored numbers for the period
// Search Insights shows, and its top queries and pages beside Google's.

type Range = { start: string; end: string };
type Numbers = { clicks: number; impressions: number; position: number | null };
type TermRow = { term: string; google: Numbers | null; bing: Numbers | null };

/** Rows per table: Bing's top terms and Google's, merged. */
const TOP_TERMS = 50;
/** Google pages read to find the ones Bing lists. */
const GOOGLE_PAGE_LOOKUP = 1000;
/** Bing lists a few hundred terms at most; all are read. */
const ALL_TERMS = 5000;

function totalsOf(rows: Array<{ clicks: number; impressions: number }>) {
  const clicks = rows.reduce((sum, row) => sum + row.clicks, 0);
  const impressions = rows.reduce((sum, row) => sum + row.impressions, 0);
  return {
    clicks,
    impressions,
    ctr: impressions > 0 ? clicks / impressions : 0,
  };
}

const inRange = (date: string, range: Range) =>
  date >= range.start && date <= range.end;

const total = (row: TermRow, key: "clicks" | "impressions") =>
  (row.google?.[key] ?? 0) + (row.bing?.[key] ?? 0);

/** Each engine's top terms, with both engines' numbers for every one of
 *  them, most clicks first. */
function mergeTerms(
  bing: Array<Numbers & { term: string }>,
  google: Array<Numbers & { term: string }>,
): TermRow[] {
  const wanted = new Set([
    ...bing.slice(0, TOP_TERMS).map((row) => row.term),
    ...google.slice(0, TOP_TERMS).map((row) => row.term),
  ]);
  const bingByTerm = new Map(bing.map((row) => [row.term, row]));
  const googleByTerm = new Map(google.map((row) => [row.term, row]));
  const rows = [...wanted].map((term) => ({
    term,
    google: googleByTerm.get(term) ?? null,
    bing: bingByTerm.get(term) ?? null,
  }));
  return sort(
    rows,
    (a, b) =>
      total(b, "clicks") - total(a, "clicks") ||
      total(b, "impressions") - total(a, "impressions"),
  );
}

async function loadQueries(projectId: string, range: Range) {
  const [bing, googleTop] = await Promise.all([
    BingRepository.aggregateTerms(projectId, "query", range, ALL_TERMS),
    GscHistoryRepository.aggregateQueryPages(projectId, range, TOP_TERMS * 10),
  ]);
  // Google's rows are per query and page, so its top queries come from the
  // top pairs, then every wanted query is summed over all its pages.
  const queries = [
    ...new Set([
      ...[...new Set(googleTop.map((row) => row.query))].slice(0, TOP_TERMS),
      ...bing.slice(0, TOP_TERMS).map((row) => row.term),
    ]),
  ];
  const google = await GscHistoryRepository.aggregateQueries(
    projectId,
    range,
    queries,
  );
  return mergeTerms(
    bing,
    sort(google, (a, b) => b.impressions - a.impressions).map((row) => ({
      term: row.query,
      ...row,
    })),
  );
}

async function loadPages(projectId: string, range: Range) {
  const [bing, google] = await Promise.all([
    BingRepository.aggregateTerms(projectId, "page", range, ALL_TERMS),
    GscHistoryRepository.aggregatePages(projectId, range, GOOGLE_PAGE_LOOKUP),
  ]);
  return mergeTerms(
    bing,
    google.map((row) => ({ term: row.page, ...row })),
  );
}

/** Bing's totals and days for the period (and its comparison), with the
 *  period's queries and pages from both engines. Null when the project has
 *  no Bing connection. */
async function getSearch(
  projectId: string,
  input: { current: Range; previous: Range | null; chart: Range },
) {
  const connection = await BingRepository.getConnection(projectId);
  if (!connection) return null;
  await BingSyncService.syncIfStale(projectId, connection.syncedAt);
  const fresh = await BingRepository.getConnection(projectId);
  const from =
    input.previous && input.previous.start < input.current.start
      ? input.previous.start
      : input.current.start;
  const [days, firstDataDay, queries, pages] = await Promise.all([
    BingRepository.listDays(projectId, { start: from, end: input.chart.end }),
    BingRepository.getFirstDataDay(projectId),
    loadQueries(projectId, input.current),
    loadPages(projectId, input.current),
  ]);
  const { previous } = input;
  return {
    siteUrl: connection.siteUrl,
    syncedAt: fresh?.syncedAt ?? null,
    syncError: fresh?.syncError ?? null,
    firstDataDay,
    totals: totalsOf(days.filter((day) => inRange(day.date, input.current))),
    prevTotals: previous
      ? totalsOf(days.filter((day) => inRange(day.date, previous)))
      : null,
    days,
    queries,
    pages,
  };
}

export const BingSearchService = { getSearch };
