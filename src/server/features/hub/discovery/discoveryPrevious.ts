import { GscHistoryRepository } from "@/server/features/gsc-history/repositories/GscHistoryRepository";
import { normalizeHost } from "@/shared/hubPath";
import { addDays } from "../hubDb";
import { TrafficRepository } from "../traffic/TrafficRepository";
import type { HubProject } from "../types";
import { pathOnSite, type loadPages } from "./discoveryPages";

// Seenly growth hub, Discovery (fork feature, see FORK-CHANGES.md): each
// page's search clicks, impressions and visits in the period before the
// table's range, for the change under the table's numbers. Each source
// keeps its own days, as the range does.

const SEARCH_PAGE_LIMIT = 5_000;

type Range = Awaited<ReturnType<typeof loadPages>>["range"];

export type PreviousTotals = {
  clicks: number;
  impressions: number;
  visits: number;
};

/** The totals of the table's `paths` only: visits also land on paths the
 *  table does not list. */
export async function loadPrevious(
  project: HubProject,
  range: Range,
  paths: readonly string[],
): Promise<Record<string, PreviousTotals>> {
  const site = normalizeHost(project.domain);
  const shift = (day: string) => addDays(day, -range.days);
  const [searchRows, visitRows] = await Promise.all([
    range.search
      ? GscHistoryRepository.aggregatePages(
          project.id,
          { start: shift(range.search.start), end: shift(range.search.end) },
          SEARCH_PAGE_LIMIT,
        )
      : Promise.resolve([]),
    TrafficRepository.pagesByChannel(
      project.id,
      shift(range.visits.start),
      shift(range.visits.end),
    ),
  ]);
  const totals: Record<string, PreviousTotals> = Object.fromEntries(
    paths.map((path) => [path, { clicks: 0, impressions: 0, visits: 0 }]),
  );
  for (const row of searchRows) {
    const total = totals[pathOnSite(row.page, site) ?? ""];
    if (!total) continue;
    total.clicks += row.clicks;
    total.impressions += row.impressions;
  }
  for (const row of visitRows) {
    const total = totals[row.path];
    if (total) total.visits += row.sessions;
  }
  return totals;
}
