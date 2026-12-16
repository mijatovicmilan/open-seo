import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { CheckCircleIcon } from "@phosphor-icons/react";
import {
  DataGrid,
  GlassDialog,
  Panel,
  PanelHead,
  SectionMessage,
  type GridColumn,
} from "@/client/components/optic";
import { BreakdownCard } from "../viz/BreakdownCard";
import { fmtCount } from "../viz/format";
import { RankList } from "../viz/RankList";
import { Sparkline } from "../viz/Sparkline";
import type { IndexOverview } from "./indexQueries";

// Seenly growth hub, Index (fork feature, see FORK-CHANGES.md): why pages
// that should rank are not indexed, after Search Console's Page indexing
// report: each reason with who can fix it, its pages and its trend; a row
// opens the fix and its pages, each linked to its Discovery drawer. And
// Google's AI search by page and by surface.

type Reason = IndexOverview["reasons"][number];

const SOURCE_LABEL = { website: "Website", google: "Google" } as const;
const SOURCE_HELP = {
  website: "A fix on the site: its pages, server, sitemap or robots.txt.",
  google:
    "Google's choice. Better, more distinct pages and links to them make it likelier to change.",
} as const;

const COLUMNS: GridColumn<Reason>[] = [
  {
    id: "reason",
    header: "Reason",
    width: "minmax(150px, 1fr)",
    cell: (reason) => (
      <span className="truncate font-medium" title={reason.label}>
        {reason.label}
      </span>
    ),
  },
  {
    id: "source",
    header: "Fixable by",
    help: "Website: you can fix it. Google: Google's call, which better pages and links can change.",
    width: "104px",
    // A phone keeps the reason whole; who fixes it is in the drawer.
    hideBelow: 480,
    cell: (reason) => (
      <span className="o-hubi-src" data-src={reason.source}>
        {SOURCE_LABEL[reason.source]}
      </span>
    ),
  },
  {
    id: "trend",
    header: "Trend",
    width: "80px",
    hideBelow: 560,
    cell: (reason) =>
      reason.trend.length > 1 ? (
        <Sparkline
          points={reason.trend.slice(-28)}
          color="var(--o-chart-bad)"
          className="o-hubc-spark"
        />
      ) : (
        <span className="o-nil">–</span>
      ),
  },
  {
    id: "pages",
    header: "Pages",
    width: "64px",
    align: "end",
    cell: (reason) => <span className="o-tnum">{fmtCount(reason.count)}</span>,
  },
];

function ReasonDialog({
  reason,
  projectId,
  onClose,
}: {
  reason: Reason;
  projectId: string;
  onClose: () => void;
}) {
  return (
    <GlassDialog
      title={reason.label}
      description={`${fmtCount(reason.count)} ${reason.count === 1 ? "page" : "pages"} · fixable by ${SOURCE_LABEL[reason.source].toLowerCase()}`}
      onClose={onClose}
      closeButton
      size="lg"
    >
      <div className="o-hubi-reason">
        <p>{reason.fix}</p>
        <p className="o-hubi-reason-src">{SOURCE_HELP[reason.source]}</p>
        <ul className="o-hubi-paths">
          {reason.paths.map((path) => (
            <li key={path}>
              <Link
                to="/p/$projectId/discovery"
                params={{ projectId }}
                search={{ page: path }}
                title="Open the page in Discovery"
              >
                {path}
              </Link>
            </li>
          ))}
        </ul>
        {reason.count > reason.paths.length ? (
          <p className="o-hubi-reason-src">
            And {fmtCount(reason.count - reason.paths.length)} more; the Pages
            table below lists them all.
          </p>
        ) : null}
      </div>
    </GlassDialog>
  );
}

export function ReasonsPanel({
  overview,
  projectId,
}: {
  overview: IndexOverview;
  projectId: string;
}) {
  const [open, setOpen] = useState<Reason | null>(null);
  const { reasons } = overview;
  return (
    <Panel className="o-viz-card" labelledBy="index-reasons">
      <PanelHead
        id="index-reasons"
        title="Why pages aren't indexed"
        count={
          reasons.length > 0
            ? fmtCount(reasons.reduce((sum, reason) => sum + reason.count, 0))
            : undefined
        }
      />
      {reasons.length === 0 ? (
        <SectionMessage
          compact
          divider
          icon={CheckCircleIcon}
          tone="ok"
          title={
            overview.summary.indexed === 0
              ? "No page has been checked yet"
              : "Every checked page that should rank is indexed"
          }
        >
          Pages not meant to rank (noindex, redirects, utility pages) are set
          apart and not counted.
        </SectionMessage>
      ) : (
        <DataGrid
          label="Reasons; open one for its fix and pages"
          columns={COLUMNS}
          rows={reasons}
          getRowId={(reason) => reason.key}
          onRowOpen={setOpen}
        />
      )}
      {open ? (
        <ReasonDialog
          reason={open}
          projectId={projectId}
          onClose={() => setOpen(null)}
        />
      ) : null}
    </Panel>
  );
}

const SURFACE_LABEL: Record<string, string> = {
  web: "Web search",
  webMultimodal: "Multimodal",
  discover: "Discover",
};

export function GoogleAiCard({ overview }: { overview: IndexOverview }) {
  const { ai } = overview;
  const pages = overview.pages
    .filter((page) => page.aiImpressions > 0)
    .map((page) => ({
      key: page.path,
      label: page.path,
      value: page.aiImpressions,
      sub: page.aiClicks > 0 ? `${fmtCount(page.aiClicks)} clicks` : null,
    }));
  const surfaces = ai.surfaces
    .filter((row) => row.impressions > 0)
    .map((row) => ({
      key: row.searchType,
      label: SURFACE_LABEL[row.searchType] ?? row.searchType,
      value: row.impressions,
      sub: row.clicks > 0 ? `${fmtCount(row.clicks)} clicks` : null,
    }));
  const empty =
    ai.daily.length === 0
      ? "Search Console's AI numbers arrive with the first daily sync."
      : `No AI search impressions in the last ${ai.days} days.`;
  return (
    <BreakdownCard
      title="Google AI search"
      tabs={[
        {
          id: "pages",
          label: "Pages",
          content: (
            <RankList
              rows={pages}
              labelHead="Page"
              valueHead="Impressions"
              title="Pages in Google's AI search"
              empty={empty}
            />
          ),
        },
        {
          id: "surfaces",
          label: "Surfaces",
          content: (
            <RankList
              rows={surfaces}
              labelHead="Surface"
              valueHead="Impressions"
              empty={empty}
            />
          ),
        },
      ]}
    />
  );
}
