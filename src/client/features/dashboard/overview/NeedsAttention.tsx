import { Link } from "@tanstack/react-router";
import { cssVars } from "@/client/components/optic";
import { pathOf } from "@/client/features/gsc-history/SearchInsightsSections";
import type { Insights } from "@/client/features/gsc-history/types";
import {
  formatCount,
  formatCtr,
  formatPosition,
} from "@/client/features/search-performance/SearchPerformanceColumns";
import {
  rankDrops,
  type DashboardRank,
} from "@/client/features/dashboard/overview/DashboardTrendCards";
import { DashPanel } from "@/client/features/dashboard/parts";

// Fork feature (FORK-CHANGES.md): the few things worth doing next, from
// Search Insights and rank tracking, each linking to where it is handled.

const TONES = {
  accent: "var(--o-info)",
  warning: "var(--o-warn)",
  danger: "var(--o-bad)",
  success: "var(--o-good)",
} as const;

type Item = {
  key: string;
  tag: string;
  tone: keyof typeof TONES;
  text: string;
  action: string;
  /** Search Insights filtered to it, or the rank tracker. */
  target: { search: { query?: string; page?: string } } | { configId: string };
};

const PER_KIND = 2;

/** "/guides/a/" → "/guides/a", as the hub screens write paths. */
function shortPath(url: string): string {
  const path = pathOf(url);
  return path.length > 1 ? path.replace(/\/+$/, "") : path;
}

type PageChange = Insights["changes"]["falling"][number];

/** What fell: clicks, or impressions when clicks did not move (0 → 0
 *  clicks is no fall). */
function fallText(row: PageChange): string {
  return row.prevClicks !== row.clicks
    ? `${formatCount(row.prevClicks)} → ${formatCount(row.clicks)} clicks`
    : `${formatCount(row.prevImpressions)} → ${formatCount(row.impressions)} impr.`;
}

export function NeedsAttention({
  projectId,
  insights,
  rank,
}: {
  projectId: string;
  insights: Insights | null;
  rank: DashboardRank;
}) {
  const items: Item[] = [
    ...(insights?.nearPageOne.slice(0, PER_KIND) ?? []).map((row) => ({
      key: `near:${row.query}`,
      tag: "Near page one",
      tone: "accent" as const,
      text: `"${row.query}" at #${formatPosition(row.position)}, ${formatCount(row.impressions)} impr.`,
      action: `+${formatCount(row.potentialClicks)} clicks at #3`,
      target: { search: { query: row.query } },
    })),
    ...(insights?.ctrGaps.slice(0, PER_KIND) ?? []).map((row) => ({
      key: `ctr:${row.query}:${row.page}`,
      tag: "Low CTR",
      tone: "warning" as const,
      text: `${shortPath(row.page)} for "${row.query}": ${formatCtr(row.ctr)} at #${formatPosition(row.position)}, ${formatCtr(row.expectedCtr)} expected`,
      action: "Improve the title",
      target: { search: { page: row.page } },
    })),
    ...(insights?.changes.falling ?? [])
      .filter(
        (row) =>
          row.clicks < row.prevClicks || row.impressions < row.prevImpressions,
      )
      .slice(0, PER_KIND)
      .map((row) => ({
        key: `fall:${row.page}`,
        tag: "Falling",
        tone: "danger" as const,
        text: `${shortPath(row.page)}: ${fallText(row)}`,
        action: "See why",
        target: { search: { page: row.page } },
      })),
    ...(rank.config
      ? rankDrops(rank)
          .slice(0, PER_KIND)
          .map((drop) => ({
            key: `rank:${drop.keyword}`,
            tag: "Rank drop",
            tone: "danger" as const,
            text: `"${drop.keyword}" fell from #${drop.from} to ${drop.to === null ? "out of the top 100" : `#${drop.to}`}`,
            action: "Rank tracking",
            target: { configId: rank.config!.id },
          }))
      : []),
    ...(insights?.newPages.slice(0, PER_KIND) ?? []).map((row) => ({
      key: `new:${row.page}`,
      tag: "New page",
      tone: "success" as const,
      text: `${shortPath(row.page)}: ${formatCount(row.impressions)} impr., ${formatCount(row.clicks)} clicks since it appeared`,
      action: "Open",
      target: { search: { page: row.page } },
    })),
  ];
  const linkClass = "o-btn o-btn-quiet o-sm shrink-0";

  return (
    <DashPanel
      id="attention"
      title="Needs attention"
      meta={<span className="o-tnum">{items.length}</span>}
      wide
    >
      {items.length === 0 ? (
        <div className="o-dash-body">
          <p className="o-dash-quiet mt-0!">
            Nothing stands out right now. Queries near page one, low CTR,
            falling pages and rank drops show up here.
          </p>
        </div>
      ) : (
        <ul className="px-(--o-pad) pb-3">
          {items.map((item) => (
            <li
              key={item.key}
              className="flex min-h-10 items-center gap-3 border-t border-(--o-line) first:border-t-0"
            >
              <span className="flex w-32 shrink-0 items-center gap-2 text-xs font-medium text-(--o-ink-2)">
                <i
                  className="o-dot"
                  style={cssVars({ "--c": TONES[item.tone] })}
                />
                {item.tag}
              </span>
              <span className="min-w-0 flex-1 truncate" title={item.text}>
                {item.text}
              </span>
              {"configId" in item.target ? (
                <Link
                  to="/p/$projectId/rank-tracking/$configId"
                  params={{ projectId, configId: item.target.configId }}
                  className={linkClass}
                >
                  {item.action}
                </Link>
              ) : (
                <Link
                  to="/p/$projectId/search-insights"
                  params={{ projectId }}
                  search={item.target.search}
                  className={linkClass}
                >
                  {item.action}
                </Link>
              )}
            </li>
          ))}
        </ul>
      )}
    </DashPanel>
  );
}
