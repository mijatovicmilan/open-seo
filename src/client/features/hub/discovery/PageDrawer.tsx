import { useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowSquareOutIcon, XIcon } from "@phosphor-icons/react";
import {
  cssVars,
  DataGrid,
  fmtInt,
  SectionMessage,
  type GridColumn,
} from "@/client/components/optic";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetTitle,
} from "@/client/components/ui/sheet";
import { LoadError } from "@/client/features/settings/optic/layout";
import { safeHttpUrl } from "@/shared/safe-url";
import type { DiscoveryRange } from "@/types/schemas/hub-discovery";
import {
  discoveryPageOptions,
  SEVERITY_COLOR,
  shortDay,
  type DiscoveryPageData,
} from "./discoveryQueries";
import { BingState, GoogleState, NOT_MEANT, VISIT_PARTS } from "./cells";
import { ChangeReads } from "./ChangeReads";
import { PageFlowStrip } from "../flow/PageFlowStrip";

// Seenly growth hub, Discovery (fork feature, see FORK-CHANGES.md): one
// page's drawer, opened from the URL (?page=): its flow (crawled to
// signed up, `PageFlowStrip`), its index state, the change
// read for an annotated day against same-type pages, and a timeline of the
// days anything touched it. Upstream's detail drawer frame (`sp-drawer` in
// the search-performance area styles), as Search Insights uses it.

type Day = DiscoveryPageData["timeline"][number];
const nil = <span className="o-nil">–</span>;
const count = (value: number) => (value ? fmtInt(value) : nil);

const TIMELINE: GridColumn<Day>[] = [
  {
    id: "date",
    header: "Day",
    width: "minmax(120px, 1fr)",
    help: "The day, and what happened on it: releases, errors, index and Core Web Vitals changes.",
    cell: (day) => (
      <span className="flex min-w-0 flex-col whitespace-normal">
        <span className="o-tnum text-(--o-ink)">{shortDay(day.date)}</span>
        {day.events.map((event, index) => (
          <span
            key={index}
            className="flex min-w-0 items-start gap-1.5 text-xs leading-4 text-(--o-ink-2)"
            title={`${event.title} (${event.source})`}
          >
            <span className="grid h-4 shrink-0 place-items-center">
              <i
                className="o-dot"
                style={cssVars({
                  "--c": SEVERITY_COLOR[event.severity] ?? "",
                })}
              />
            </span>
            <span className="min-w-0 [overflow-wrap:anywhere]">
              {event.title}
            </span>
          </span>
        ))}
      </span>
    ),
  },
  {
    id: "crawl",
    header: "Crawls",
    width: "64px",
    align: "end",
    help: "Crawler requests (Cloudflare, UTC days); AI crawlers in the tooltip, errors in red.",
    cell: (day) => {
      const total = day.crawl.ai + day.crawl.search + day.crawl.other;
      return total ? (
        <span
          className="o-tnum"
          style={day.crawl.errors ? { color: "var(--o-bad)" } : undefined}
          title={`AI ${day.crawl.ai} · search ${day.crawl.search} · other ${day.crawl.other}${day.crawl.errors ? ` · ${day.crawl.errors} errors` : ""}`}
        >
          {fmtInt(total)}
        </span>
      ) : (
        nil
      );
    },
  },
  {
    id: "search",
    header: "Search",
    width: "72px",
    align: "end",
    help: "Search Console clicks / impressions (Pacific days).",
    cell: (day) =>
      day.search.impressions ? (
        <span
          className="o-tnum"
          title={`${fmtInt(day.search.clicks)} clicks, ${fmtInt(day.search.impressions)} impressions`}
        >
          {fmtInt(day.search.clicks)}
          <span className="text-(--o-ink-3)">
            /{fmtInt(day.search.impressions)}
          </span>
        </span>
      ) : (
        nil
      ),
  },
  {
    id: "ai",
    header: "AI impr.",
    width: "68px",
    align: "end",
    hideBelow: 520,
    help: "Impressions in Google's AI features.",
    cell: (day) => count(day.aiImpressions),
  },
  {
    id: "visits",
    header: "Visits",
    width: "60px",
    align: "end",
    help: "Sessions that landed here (PostHog), by channel in the tooltip.",
    cell: (day) => {
      const total = VISIT_PARTS.reduce(
        (sum, part) => sum + day.visits[part.key],
        0,
      );
      return total ? (
        <span
          className="o-tnum"
          title={VISIT_PARTS.filter((part) => day.visits[part.key] > 0)
            .map((part) => `${part.label} ${day.visits[part.key]}`)
            .join(" · ")}
        >
          {fmtInt(total)}
        </span>
      ) : (
        nil
      );
    },
  },
  {
    id: "signups",
    header: "Signups",
    width: "68px",
    align: "end",
    hideBelow: 480,
    help: "Signups credited to the page (either credit); CTA clicks on it in the tooltip.",
    cell: (day) =>
      day.signups || day.ctaClicks ? (
        <span className="o-tnum" title={`${day.ctaClicks} CTA clicks`}>
          {count(day.signups)}
        </span>
      ) : (
        nil
      ),
  },
];

// A day lists its events under the date, so its row grows; the numbers sit
// on the date's line. One-line rows stay 40px.
const GROWING_ROWS =
  "[&_.o-tbody_.o-row]:h-auto! [&_.o-tbody_.o-row]:min-h-(--o-row) [&_.o-tbody_.o-row]:items-start! [&_.o-tbody_.o-row]:py-2.5!";

const active = (day: Day) =>
  day.events.length > 0 ||
  day.crawl.ai + day.crawl.search + day.crawl.other > 0 ||
  day.search.impressions > 0 ||
  day.aiImpressions > 0 ||
  day.signups > 0 ||
  day.ctaClicks > 0 ||
  Object.values(day.visits).some((value) => value > 0);

/** The drawer body's shape while the page loads: the state tags, the change
 *  read and the timeline, with the real headings. Replaced whole when the
 *  page lands, so nothing painted moves. */
function DrawerGhost({ days }: { days: DiscoveryRange }) {
  return (
    <div aria-busy aria-label="Loading">
      <div className="flex h-9 items-center gap-2 px-6 pt-4">
        <span className="o-ghost" style={{ width: 96, height: 20 }} />
        <span className="o-ghost" style={{ width: 80, height: 20 }} />
      </div>
      <section className="px-6 pt-4">
        <div className="flex h-8 items-center justify-between gap-2">
          <span className="o-ghost" style={{ width: 96 }} />
          <span className="o-ghost" style={{ width: 200, height: 32 }} />
        </div>
        <ul className="m-0 mt-2 list-none space-y-2 p-0">
          {[0, 1].map((index) => (
            <li key={index} className="flex flex-col gap-2 py-1">
              <span className="o-ghost" style={{ width: 160 }} />
              <span className="o-ghost" style={{ width: "86%" }} />
              <span className="o-ghost" style={{ width: "54%" }} />
            </li>
          ))}
        </ul>
      </section>
      <section className="pt-4">
        <h3 className="o-sub-title m-0 px-6 pb-2">Last {days} days</h3>
        <DataGrid
          label="Timeline"
          columns={TIMELINE}
          rows={[]}
          getRowId={(day) => day.date}
          loading={6}
        />
      </section>
    </div>
  );
}

function DrawerBody({
  projectId,
  days,
  path,
  change,
  onChange,
}: {
  projectId: string;
  days: DiscoveryRange;
  path: string;
  change: string | null;
  onChange: (date: string) => void;
}) {
  const query = useQuery(discoveryPageOptions(projectId, days, path, change));
  if (query.isError && !query.data) {
    return (
      <div className="px-6 pt-4">
        <LoadError
          error={query.error}
          fallback="This page could not be loaded."
          onRetry={() => void query.refetch()}
          retrying={query.isFetching}
        />
      </div>
    );
  }
  const data = query.data;
  if (!data) return <DrawerGhost days={days} />;
  const timeline = data.timeline.filter(active);
  return (
    <div>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 px-6 pt-4">
        {data.row ? (
          <>
            {data.sources.inspection ? (
              <span className="flex min-w-0 items-center gap-1.5 text-xs text-(--o-ink-2)">
                Google
                <GoogleState row={data.row} />
              </span>
            ) : null}
            {data.sources.bing ? (
              <span className="flex min-w-0 items-center gap-1.5 text-xs text-(--o-ink-2)">
                Bing
                <BingState row={data.row} />
              </span>
            ) : null}
          </>
        ) : (
          <span className="text-xs text-(--o-ink-2)">
            Nothing recorded for this page in the last {days} days.
          </span>
        )}
      </div>
      <ChangeReads changes={data.changes} change={change} onChange={onChange} />
      <section className="pt-4">
        <h3 className="o-sub-title m-0 px-6 pb-2">Last {days} days</h3>
        {timeline.length === 0 ? (
          <SectionMessage compact title="No activity in the range">
            No crawl, impression, visit or change landed on this page.
          </SectionMessage>
        ) : (
          <div className={GROWING_ROWS}>
            <DataGrid
              label="Timeline"
              columns={TIMELINE}
              rows={timeline}
              getRowId={(day) => day.date}
            />
          </div>
        )}
      </section>
    </div>
  );
}

/** The page's flow strip, told when the page is not meant to rank so it
 *  says so as the chips do ("Utility page"), not "Not indexed". Shares
 *  the drawer body's query. */
function DrawerFlow({
  projectId,
  days,
  path,
  change,
}: {
  projectId: string;
  days: DiscoveryRange;
  path: string;
  change: string | null;
}) {
  const query = useQuery(discoveryPageOptions(projectId, days, path, change));
  const notMeant = query.data?.row?.notMeantToRank;
  return (
    <PageFlowStrip
      projectId={projectId}
      days={days}
      path={path}
      notMeantToRank={notMeant ? NOT_MEANT[notMeant] : null}
    />
  );
}

export function PageDrawer({
  projectId,
  days,
  path,
  change,
  url,
  onChange,
  onClose,
}: {
  projectId: string;
  days: DiscoveryRange;
  path: string | null;
  change: string | null;
  /** The page's full URL, when the table knows it. */
  url: string | null;
  onChange: (date: string) => void;
  onClose: () => void;
}) {
  const focusRef = useRef<HTMLDivElement>(null);
  // The last page stays in the drawer while it slides closed.
  const [last, setLast] = useState(path);
  if (path && path !== last) setLast(path);
  const shown = path ?? last;
  const href = url ? safeHttpUrl(url) : null;
  return (
    <Sheet
      open={path !== null}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <SheetContent
        showCloseButton={false}
        initialFocus={focusRef}
        className="o-area-search-performance sp-drawer o-thick"
      >
        <div ref={focusRef} tabIndex={-1} className="sp-drawer-focus" />
        {shown ? (
          <>
            <header className="sp-drawer-head">
              <div className="sp-drawer-nav">
                <SheetDescription className="sp-eyebrow">Page</SheetDescription>
                <SheetClose
                  render={
                    <button
                      type="button"
                      className="o-btn o-btn-quiet o-sm o-icon-btn"
                      aria-label="Close"
                    />
                  }
                >
                  <XIcon aria-hidden />
                </SheetClose>
              </div>
              <SheetTitle className="sp-drawer-title">
                {href ? (
                  <a href={href} target="_blank" rel="noreferrer">
                    <span>{shown}</span>
                    <ArrowSquareOutIcon aria-hidden />
                  </a>
                ) : (
                  shown
                )}
              </SheetTitle>
            </header>
            <div className="sp-drawer-body">
              <DrawerFlow
                key={`flow-${shown}`}
                projectId={projectId}
                days={days}
                path={shown}
                change={change}
              />
              <DrawerBody
                key={shown}
                projectId={projectId}
                days={days}
                path={shown}
                change={change}
                onChange={onChange}
              />
            </div>
          </>
        ) : null}
      </SheetContent>
    </Sheet>
  );
}
