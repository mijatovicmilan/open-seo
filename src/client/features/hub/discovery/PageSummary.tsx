import { cn } from "cn";
import { cssVars, fmtInt } from "@/client/components/optic";
import {
  matchesFilter,
  type DiscoveryFilter,
  type DiscoveryViewFilter,
} from "@/types/schemas/hub-discovery";
import { ServiceIcon } from "../ServiceIcon";
import type { DiscoveryPagesData, DiscoveryRow } from "./discoveryQueries";
import type { Sources } from "./pageColumns";

// Seenly growth hub, Discovery (fork feature, see FORK-CHANGES.md): the top
// of the pages panel. A row of counts (every page, indexed, shown in
// Google, visited, brought signups) that are also the table's filters,
// set like the hub's KPI tiles, and under it the problem filters that have
// pages, as chips. Indexed is a share of the sitemap's pages, as the
// overview and Flow count it; the rest are shares of every page.

export function matchesView(
  row: DiscoveryRow,
  filter: DiscoveryViewFilter,
): boolean {
  switch (filter) {
    case "indexed":
      // Of the sitemap's pages, as the tile counts them.
      return row.google === "indexed" && row.inSitemap;
    case "impressions":
      return row.search.impressions > 0;
    case "visited":
      return row.visits.total > 0;
    default:
      return matchesFilter(row, filter);
  }
}

type Tile = {
  id: DiscoveryViewFilter;
  label: string;
  /** The source the count needs; off shows a dash. */
  source?: keyof Sources;
  /** The connectors the count reads, for its mark. */
  from: string[];
  help: string;
};

const TILES: Tile[] = [
  {
    id: "all",
    from: ["sitemap"],
    label: "Pages",
    help: "Sitemap pages plus every page visited in the range.",
  },
  {
    id: "indexed",
    from: ["url_inspection"],
    label: "Indexed by Google",
    source: "inspection",
    help: "Google's URL Inspection says the page is indexed, of the pages in the sitemap (the ones Google is asked to index).",
  },
  {
    id: "impressions",
    from: ["search_console"],
    label: "Shown in Google",
    source: "search",
    help: "Pages with Search Console impressions in the range.",
  },
  {
    id: "visited",
    from: ["posthog_traffic"],
    label: "Visited",
    source: "traffic",
    help: "Pages a session landed on in the range (PostHog).",
  },
  {
    id: "converts",
    from: ["posthog_traffic"],
    label: "Brought signups",
    source: "traffic",
    help: "Pages credited with a signup, first or last page.",
  },
];

/** The problem filters, shown as chips when they hold pages. */
const ISSUES: { id: DiscoveryFilter; label: string; color: string }[] = [
  {
    id: "visited_not_indexed",
    label: "Visited, not indexed",
    color: "var(--o-bad)",
  },
  { id: "bot_errors", label: "Crawler errors", color: "var(--o-bad)" },
  {
    id: "ai_no_visits",
    label: "AI reads, no AI visits",
    color: "var(--o-warn)",
  },
  { id: "bing_not_google", label: "Bing, not Google", color: "var(--o-warn)" },
];

export function PageSummary({
  data,
  sources,
  filter,
  onFilter,
}: {
  data: DiscoveryPagesData | undefined;
  sources: Sources;
  filter: DiscoveryViewFilter;
  onFilter: (filter: DiscoveryViewFilter) => void;
}) {
  const pages = data?.pages ?? [];
  const count = (id: DiscoveryViewFilter) =>
    pages.filter((row) => matchesView(row, id)).length;
  const total = pages.length;
  const sitemap = pages.filter((row) => row.inSitemap);
  const sub = (id: DiscoveryViewFilter, value: number) => {
    if (id === "all") {
      return sitemap.length < total
        ? `${fmtInt(sitemap.length)} in sitemap`
        : null;
    }
    if (id === "indexed") {
      return `of ${fmtInt(sitemap.length)}`;
    }
    return value > 0 ? `${Math.round((value / total) * 100)}% of pages` : null;
  };
  const fresh = data?.freshness.sources ?? [];
  return (
    <ul className="o-disc-tiles" aria-label="Pages by state">
      {TILES.map((tile) => {
        const off = tile.source ? !sources[tile.source] : false;
        const value = count(tile.id);
        const on = filter === tile.id && tile.id !== "all";
        const line = data && !off ? sub(tile.id, value) : null;
        return (
          <li key={tile.id} data-on={on ? "" : undefined}>
            <button
              type="button"
              aria-pressed={on}
              disabled={off}
              title={tile.help}
              onClick={() => onFilter(on ? "all" : tile.id)}
            >
              <span className="o-viz-tile-label">
                <span title={tile.label}>{tile.label}</span>
              </span>
              <span className="o-viz-tile-line">
                {!data ? (
                  <span className="o-viz-tile-value">
                    <span
                      className="o-ghost"
                      style={{ width: 48, height: 20 }}
                    />
                  </span>
                ) : (
                  <span className={cn("o-viz-tile-value", off && "o-nil")}>
                    {off ? "–" : fmtInt(value)}
                  </span>
                )}
                <span className="o-viz-tile-cmp">{line}</span>
              </span>
            </button>
            {/* Beside the button, not in it: the mark is a button too. */}
            <span className="o-disc-tile-src">
              <ServiceIcon
                sources={fresh.filter((source) =>
                  tile.from.includes(source.id),
                )}
              />
            </span>
          </li>
        );
      })}
    </ul>
  );
}

/** The problem filters that hold pages (and the chosen one), as chips. */
export function IssueChips({
  data,
  filter,
  onFilter,
}: {
  data: DiscoveryPagesData | undefined;
  filter: DiscoveryViewFilter;
  onFilter: (filter: DiscoveryViewFilter) => void;
}) {
  if (!data) return null;
  const shown = ISSUES.filter(
    (issue) => (data.counts[issue.id] ?? 0) > 0 || filter === issue.id,
  );
  if (shown.length === 0) return null;
  return (
    <div className="o-disc-issues" role="group" aria-label="Problems">
      {shown.map((issue) => {
        const on = filter === issue.id;
        return (
          <button
            key={issue.id}
            type="button"
            className="o-disc-issue"
            aria-pressed={on}
            style={cssVars({ "--c": issue.color })}
            onClick={() => onFilter(on ? "all" : issue.id)}
          >
            <i aria-hidden />
            {issue.label}
            <span className="o-tnum">{fmtInt(data.counts[issue.id] ?? 0)}</span>
          </button>
        );
      })}
    </div>
  );
}
