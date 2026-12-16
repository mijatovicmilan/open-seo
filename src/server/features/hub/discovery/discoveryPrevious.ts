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

export async function loadPrevious(
  project: HubProject,
  range: Range,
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
  const totals: Record<string, PreviousTotals> = {};
  const totalFor = (path: string) =>
    (totals[path] ??= { clicks: 0, impressions: 0, visits: 0 });
  for (const row of searchRows) {
    const path = pathOnSite(row.page, site);
    if (!path) continue;
    const total = totalFor(path);
    total.clicks += row.clicks;
    total.impressions += row.impressions;
  }
  for (const row of visitRows) totalFor(row.path).visits += row.sessions;
  return totals;
}
