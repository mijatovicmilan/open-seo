import { cn } from "cn";
import { cssVars, fmtInt } from "@/client/components/optic";
import {
  matchesFilter,
  type DiscoveryFilter,
  type DiscoveryViewFilter,
} from "@/types/schemas/hub-discovery";
import type { DiscoveryPagesData, DiscoveryRow } from "./discoveryQueries";
import type { Sources } from "./pageColumns";

// Seenly growth hub, Discovery (fork feature, see FORK-CHANGES.md): the top
// of the pages panel. A row of counts (every page, indexed, shown in
// Google, visited, brought signups) that are also the table's filters,
// and under it the problem filters that have pages, as chips.

export function matchesView(
  row: DiscoveryRow,
  filter: DiscoveryViewFilter,
): boolean {
  switch (filter) {
    case "indexed":
      return row.google === "indexed";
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
  help: string;
};

const TILES: Tile[] = [
  {
    id: "all",
    label: "Pages",
    help: "Sitemap pages plus every page visited in the range.",
  },
  {
    id: "indexed",
    label: "Indexed by Google",
    source: "inspection",
    help: "Google's URL Inspection says the page is indexed.",
  },
  {
    id: "impressions",
    label: "Shown in Google",
    source: "search",
    help: "Pages with Search Console impressions in the range.",
  },
  {
    id: "visited",
    label: "Visited",
    source: "traffic",
    help: "Pages a session landed on in the range (PostHog).",
  },
  {
    id: "converts",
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
  return (
    <ul className="o-disc-tiles" aria-label="Pages by state">
      {TILES.map((tile) => {
        const off = tile.source ? !sources[tile.source] : false;
        const value = count(tile.id);
        const on = filter === tile.id && tile.id !== "all";
        return (
          <li key={tile.id} data-on={on ? "" : undefined}>
            <button
              type="button"
              aria-pressed={on}
              disabled={off}
              title={tile.help}
              onClick={() => onFilter(on ? "all" : tile.id)}
            >
              <span className="o-disc-tile-label">{tile.label}</span>
              {!data ? (
                <span className="o-disc-tile-value">
                  <span className="o-ghost" style={{ width: 48, height: 18 }} />
                </span>
              ) : (
                <span className={cn("o-disc-tile-value", off && "o-nil")}>
                  {off ? "–" : fmtInt(value)}
                  {!off && tile.id !== "all" && value > 0 ? (
                    <small>{Math.round((value / total) * 100)}%</small>
                  ) : null}
                </span>
              )}
            </button>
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
