import { useMemo, useState } from "react";
import { sort } from "remeda";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ArrowClockwiseIcon, ArrowSquareOutIcon } from "@phosphor-icons/react";
import { toast } from "sonner";
import {
  btnClass,
  Btn,
  cssVars,
  DataGrid,
  fmtInt,
  Pager,
  Panel,
  PanelHead,
  Seg,
  SectionMessage,
  type GridColumn,
} from "@/client/components/optic";
import { ChoiceMenu } from "@/client/features/charts/ChoiceMenu";
import { recheckIndexPage } from "@/serverFunctions/hub-index";
import {
  indexOverviewOptions,
  shortDate,
  type IndexOverview,
  type IndexPage,
} from "./indexQueries";

// Seenly growth hub, Index (fork feature, see FORK-CHANGES.md): one row per
// page with Google's verdict and reason, Bing's state and the page's AI
// search numbers, problems first.

const PAGE_SIZE = 25;
/** Under this table width the Google state moves under the path (the
 *  same width as the container query in hub-crawlers.css). */
const NARROW = 480;
const nil = <span className="o-nil">–</span>;

type Filter = "all" | "problems" | "not_meant" | "unchecked";

const NOT_MEANT_LABEL: Record<
  NonNullable<IndexPage["notMeantToRank"]>,
  string
> = {
  noindex: "Has noindex",
  redirect: "Redirects",
  canonical: "Canonical points elsewhere",
  utility: "Utility page",
};

const BING_LABEL: Record<IndexPage["bing"], string> = {
  indexed: "Indexed",
  crawled: "Crawled, no proof",
  unknown: "Unknown",
};

function rank(page: IndexPage): number {
  if (page.reason) return 0;
  if (page.google === "unknown") return 1;
  if (page.notMeantToRank) return 2;
  return 3;
}

function State({
  color,
  label,
  title,
}: {
  color: string;
  label: string;
  title?: string;
}) {
  return (
    <span
      className="o-hubc-pill max-w-full"
      style={cssVars({ "--c": color })}
      title={title ?? label}
    >
      <span className="truncate">{label}</span>
    </span>
  );
}

function GoogleCell({ page }: { page: IndexPage }) {
  const detail =
    [
      page.coverageState,
      page.otherCanonical ? `Google chose ${page.otherCanonical}` : null,
    ]
      .filter(Boolean)
      .join(" · ") || undefined;
  if (page.notMeantToRank) {
    return (
      <State
        color="var(--o-ink-3)"
        label={NOT_MEANT_LABEL[page.notMeantToRank]}
        title={detail ?? "Not meant to rank"}
      />
    );
  }
  if (page.google === "indexed") {
    return <State color="var(--o-good)" label="Indexed" title={detail} />;
  }
  if (page.reason) {
    return (
      <State color="var(--o-bad)" label={page.reason.label} title={detail} />
    );
  }
  return (
    <State
      color="var(--o-ink-3)"
      label={page.lastError ? "Check failed" : "Not checked yet"}
      title={page.lastError ?? undefined}
    />
  );
}

function BingCell({ page }: { page: IndexPage }) {
  const color =
    page.bing === "indexed"
      ? "var(--o-good)"
      : page.bing === "crawled"
        ? "var(--o-warn)"
        : "var(--o-ink-3)";
  const crawled = shortDate(page.bingCrawledAt);
  return (
    <State
      color={color}
      label={BING_LABEL[page.bing]}
      title={
        [
          page.bingImpressions > 0
            ? `${fmtInt(page.bingImpressions)} Bing impressions in 90 days`
            : null,
          crawled ? `Crawled ${crawled}` : null,
          page.bingHttpStatus ? `HTTP ${page.bingHttpStatus}` : null,
        ]
          .filter(Boolean)
          .join(" · ") || undefined
      }
    />
  );
}

export function IndexPagesPanel({
  projectId,
  overview,
  bingConnected,
  aiConnected,
}: {
  projectId: string;
  overview: IndexOverview;
  bingConnected: boolean;
  aiConnected: boolean;
}) {
  const queryClient = useQueryClient();
  const [filter, setFilter] = useState<Filter>("all");
  const [page, setPage] = useState(1);
  const recheck = useMutation({
    mutationFn: (path: string) =>
      recheckIndexPage({ data: { projectId, path } }),
    onSuccess: (result, path) => {
      if (!result.ok) {
        toast.error(result.message);
        return;
      }
      toast.success(`${path} is next in line for Google's URL Inspection.`);
      void queryClient.invalidateQueries({
        queryKey: indexOverviewOptions(projectId).queryKey,
      });
    },
  });

  const { summary } = overview;
  const sorted = useMemo(
    () =>
      sort(
        overview.pages,
        (a, b) =>
          rank(a) - rank(b) ||
          b.aiImpressions - a.aiImpressions ||
          a.path.localeCompare(b.path),
      ),
    [overview.pages],
  );
  const shown = sorted.filter((row) =>
    filter === "problems"
      ? row.reason !== null
      : filter === "not_meant"
        ? row.notMeantToRank !== null
        : filter === "unchecked"
          ? row.google === "unknown" && row.notMeantToRank === null
          : true,
  );
  const filters: { value: Filter; label: string; hint: string }[] = [
    { value: "all", label: "All", hint: fmtInt(summary.pages) },
    {
      value: "problems",
      label: "Not indexed",
      hint: fmtInt(summary.notIndexed),
    },
    {
      value: "not_meant",
      label: "Not for search",
      hint: fmtInt(summary.notMeantToRank),
    },
    {
      value: "unchecked",
      label: "Unchecked",
      hint: fmtInt(summary.notInspected),
    },
  ];
  const choose = (next: Filter) => {
    setFilter(next);
    setPage(1);
  };
  const pageCount = Math.max(1, Math.ceil(shown.length / PAGE_SIZE));
  const current = Math.min(page, pageCount);
  const rows = shown.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE);

  const columns: GridColumn<IndexPage>[] = [
    {
      id: "path",
      header: "Page",
      width: "minmax(120px, 1fr)",
      // On a phone the Google column goes and its state sits under the
      // path, so the path keeps the width to be read whole.
      cell: (row) => (
        <span className="o-hubi-cell">
          <Link
            to="/p/$projectId/discovery"
            params={{ projectId }}
            search={{ page: row.path }}
            className="o-hubi-path"
            title={`${row.url}: open in Discovery`}
          >
            {row.path}
          </Link>
          <span className="o-hubi-sub">
            <GoogleCell page={row} />
          </span>
        </span>
      ),
    },
    {
      id: "google",
      header: "Google",
      width: "minmax(150px, 240px)",
      hideBelow: NARROW,
      help: "URL Inspection's verdict, or why the page should not rank.",
      cell: (row) => <GoogleCell page={row} />,
    },
    {
      id: "crawl",
      header: "Last crawl",
      width: "96px",
      hideBelow: 900,
      help: "When Googlebot last fetched the page.",
      cell: (row) => shortDate(row.lastCrawlTime) ?? nil,
    },
    ...(bingConnected
      ? [
          {
            id: "bing",
            header: "Bing",
            width: "168px",
            hideBelow: 720,
            help: "Indexed: Bing showed the page in results in the last 90 days. Crawled, no proof: Bing fetched it but never showed it.",
            cell: (row: IndexPage) => <BingCell page={row} />,
          },
        ]
      : []),
    ...(aiConnected
      ? [
          {
            id: "ai-impressions",
            header: "AI impr.",
            width: "80px",
            align: "end" as const,
            hideBelow: 560,
            help: `Impressions in Google's AI Overviews, AI Mode and Discover AI features, last ${overview.ai.days} days.`,
            cell: (row: IndexPage) =>
              row.aiImpressions ? fmtInt(row.aiImpressions) : nil,
          },
          {
            id: "ai-clicks",
            header: "AI clicks",
            width: "80px",
            align: "end" as const,
            hideBelow: 640,
            help: `Clicks from Google's AI features, last ${overview.ai.days} days.`,
            cell: (row: IndexPage) =>
              row.aiClicks ? fmtInt(row.aiClicks) : nil,
          },
        ]
      : []),
  ];

  return (
    <Panel>
      <PanelHead
        title="Pages"
        count={fmtInt(shown.length)}
        actions={
          <>
            {/* The four filters with their counts are wider than a phone's
                panel, so narrow screens pick them from a menu. */}
            <span className="max-sm:hidden">
              <Seg<Filter>
                label="Show"
                size="sm"
                value={filter}
                onChange={choose}
                options={filters.map((option) => ({
                  value: option.value,
                  label: `${option.label} ${option.hint}`,
                }))}
              />
            </span>
            <span className="sm:hidden">
              <ChoiceMenu<Filter>
                label="Show"
                value={filter}
                onChange={choose}
                options={filters}
              />
            </span>
          </>
        }
      />
      {shown.length === 0 ? (
        <SectionMessage
          compact
          divider
          title={
            filter === "problems"
              ? "Every checked page that should rank is indexed."
              : filter === "not_meant"
                ? "No page is set apart as not meant to rank."
                : filter === "unchecked"
                  ? "Every page has been checked."
                  : "No pages yet: the sitemap connector lists them first."
          }
        />
      ) : (
        <>
          <div className="o-hubi-grid">
            <DataGrid
              label="Pages and their index state"
              columns={columns}
              rows={rows}
              getRowId={(row) => row.path}
              actionsWidth="72px"
              rowActions={(row) => (
                <>
                  <Btn
                    variant="quiet"
                    size="sm"
                    className="o-icon-btn"
                    aria-label={`Check ${row.path} again`}
                    title="Check again with URL Inspection"
                    pending={
                      recheck.isPending && recheck.variables === row.path
                    }
                    icon={<ArrowClockwiseIcon aria-hidden />}
                    onClick={() => recheck.mutate(row.path)}
                  />
                  {row.inspectionLink ? (
                    <a
                      href={row.inspectionLink}
                      target="_blank"
                      rel="noreferrer"
                      className={`${btnClass("quiet", "sm")} o-icon-btn`}
                      aria-label={`Open ${row.path} in Search Console`}
                      title="Open the inspection in Search Console"
                    >
                      <ArrowSquareOutIcon aria-hidden />
                    </a>
                  ) : null}
                </>
              )}
            />
          </div>
          <Pager page={current} pageCount={pageCount} onPage={setPage} />
        </>
      )}
    </Panel>
  );
}
