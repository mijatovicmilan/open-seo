import { Link, useNavigate } from "@tanstack/react-router";
import { FilesIcon } from "@phosphor-icons/react";
import {
  btnClass,
  DataGrid,
  fmtInt,
  Panel,
  PanelHead,
  SectionMessage,
  type GridColumn,
} from "@/client/components/optic";
import type { FlowRange, FlowStepId } from "@/types/schemas/hub-flow";
import { NOT_MEANT, State } from "../discovery/cells";
import type { Flow, FlowPage } from "./flowQueries";

// Seenly growth hub, Flow (fork feature, see FORK-CHANGES.md): the site's
// top pages by visits, each with its own flow (crawled, indexed, shown,
// visited, clicked, signed up; the sessions that landed on it). A column
// shows only when its step has a source and some page has a number in it;
// a row opens the page's drawer on the Discovery screen.

const nil = <span className="o-nil">–</span>;
const count = (value: number) =>
  value ? <span className="o-tnum">{fmtInt(value)}</span> : nil;

function IndexState({ page }: { page: FlowPage }) {
  if (page.notMeantToRank) {
    return (
      <State color="var(--o-ink-3)" label={NOT_MEANT[page.notMeantToRank]} />
    );
  }
  if (page.google === "indexed") {
    return <State color="var(--o-good)" label="Indexed" />;
  }
  if (page.google === "not_indexed") {
    return (
      <State color="var(--o-bad)" label={page.googleReason ?? "Not indexed"} />
    );
  }
  if (page.google === "unknown") {
    return <State color="var(--o-ink-3)" label="Not checked yet" />;
  }
  return nil;
}

/** `count`: the column's number, so a column no page has a number in
 *  can step aside. */
type Column = GridColumn<FlowPage> & {
  step: FlowStepId | null;
  count?: (page: FlowPage) => number;
};

function columns(fallback: boolean): Column[] {
  return [
    {
      id: "path",
      step: null,
      header: "Page",
      width: "minmax(160px, 1fr)",
      cell: (page) => (
        <span className="truncate text-(--o-ink)" title={page.path}>
          {page.path}
        </span>
      ),
    },
    {
      id: "crawls",
      step: "found",
      header: "Crawled",
      width: "80px",
      align: "end",
      hideBelow: 560,
      help: "Crawler requests for the page (Cloudflare, UTC days); uptime monitors left out.",
      count: (page) => page.crawls,
      cell: (page) => count(page.crawls),
    },
    {
      id: "indexed",
      step: "indexed",
      header: "Indexed",
      // Room for the longest reason chip ("Discovered, not crawled").
      width: "minmax(184px, 224px)",
      hideBelow: 640,
      help: "Google's index state today (URL Inspection).",
      cell: (page) => <IndexState page={page} />,
    },
    {
      id: "impressions",
      step: "shown",
      header: "Impressions",
      width: "96px",
      align: "end",
      hideBelow: 480,
      help: "Google search impressions up to Google's newest final day, as Discovery counts them. Bing's are in the Shown stage.",
      count: (page) => page.impressions,
      cell: (page) => count(page.impressions),
    },
    {
      id: "visits",
      step: "visited",
      header: "Visits",
      width: "72px",
      align: "end",
      help: "Visits that landed on the page (PostHog).",
      count: (page) => page.visits,
      cell: (page) => count(page.visits),
    },
    {
      id: "clicks",
      step: "clicked",
      header: fallback ? "Key events" : "Clicks",
      width: "88px",
      align: "end",
      help: fallback
        ? "PostHog key events in visits that landed on the page. No click IDs yet, so key events stand in for clicks."
        : "CTA clicks in sessions that landed on the page.",
      count: (page) => page.clicks,
      cell: (page) => count(page.clicks),
    },
    {
      id: "signups",
      step: "signed_up",
      header: "Signups",
      width: "72px",
      align: "end",
      hideBelow: 400,
      help: "Accounts whose click came from a session that landed on the page.",
      count: (page) => page.signups,
      cell: (page) => count(page.signups),
    },
  ];
}

export function FlowPagesPanel({
  projectId,
  flow,
  days,
}: {
  projectId: string;
  /** undefined while the first answer loads. */
  flow: Flow | undefined;
  days: FlowRange;
}) {
  const navigate = useNavigate();
  const steps = new Map(flow?.steps.map((step) => [step.id, step]));
  const fallback = steps.get("clicked")?.fallback ?? false;
  const pages = flow?.pages;
  // Until the flow lands, every column holds its place; then a column
  // whose step has no source, or that no page has a number in, steps aside.
  const shown = columns(fallback).filter(
    (column) =>
      !flow ||
      !column.step ||
      (!steps.get(column.step)?.empty &&
        (!column.count ||
          !pages?.length ||
          pages.some((page) => (column.count?.(page) ?? 0) > 0))),
  );
  return (
    <Panel labelledBy="hub-flow-pages">
      <PanelHead
        id="hub-flow-pages"
        title="Top pages"
        count={pages && pages.length > 0 ? pages.length : null}
        actions={
          <Link
            to="/p/$projectId/discovery"
            params={{ projectId }}
            search={days === 28 ? {} : { days }}
            className={btnClass("quiet", "sm")}
          >
            All pages
          </Link>
        }
      />
      {pages && pages.length === 0 ? (
        <SectionMessage divider compact icon={FilesIcon} title="No pages yet">
          No page had crawls, impressions or visits in the last {days} days.
        </SectionMessage>
      ) : (
        <DataGrid
          label="Top pages by visits"
          columns={shown}
          rows={pages ?? []}
          getRowId={(page) => page.path}
          loading={pages ? false : 10}
          onRowOpen={(page) =>
            void navigate({
              to: "/p/$projectId/discovery",
              params: { projectId },
              search: { page: page.path, ...(days === 28 ? {} : { days }) },
            })
          }
        />
      )}
    </Panel>
  );
}
