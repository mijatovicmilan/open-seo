import { useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowSquareOutIcon, XIcon } from "@phosphor-icons/react";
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
import { PageFlowStrip } from "../flow/PageFlowStrip";
import { TrendChart } from "../viz/TrendChart";
import { NOT_MEANT } from "./cells";
import { ChangeReads } from "./ChangeReads";
import {
  discoveryInboxOptions,
  discoveryPageOptions,
} from "./discoveryQueries";
import { DrawerAi, DrawerCrawls, DrawerQueries } from "./DrawerActivity";
import { DrawerInsights, insightsFor } from "./DrawerInsights";
import { DrawerSearch } from "./DrawerSearch";
import { DrawerTimeline } from "./DrawerTimeline";
import { DrawerVerdict } from "./DrawerVerdict";

// Seenly growth hub, Discovery (fork feature, see FORK-CHANGES.md): one
// page's drawer, opened from the URL (?page=), in the order of Search
// Console's URL Inspection: the index verdict, the page's Google search
// with releases marked, its crawlers, what AI did with it, its top
// queries, its flow (crawled to signed up, `PageFlowStrip`), the inbox
// insights that name it, the change read for an annotated day, and the
// daily log. Upstream's detail drawer frame (`sp-drawer` in the
// search-performance area styles), as Search Insights uses it.

/** The drawer body's shape while the page loads: the verdict, the search
 *  chart and a list, with the real headings. Replaced whole when the page
 *  lands, so nothing painted moves. */
function DrawerGhost() {
  return (
    <div aria-busy aria-label="Loading">
      <section className="o-disc-verdict">
        <div className="o-disc-verdict-head">
          <span className="o-ghost" style={{ width: 20, height: 20 }} />
          <div className="min-w-0">
            <h3>
              <span className="o-ghost" style={{ width: 180 }} />
            </h3>
            <p>
              <span className="o-ghost" style={{ width: 240 }} />
            </p>
          </div>
        </div>
        <dl className="o-disc-facts">
          {[120, 40, 160].map((width, index) => (
            <span key={index} className="contents">
              <dt>
                <span className="o-ghost" style={{ width: 88 }} />
              </dt>
              <dd>
                <span className="o-ghost" style={{ width }} />
              </dd>
            </span>
          ))}
        </dl>
      </section>
      <section className="o-disc-sec">
        <div className="o-disc-sec-head">
          <h3>Google search</h3>
        </div>
        <TrendChart loading height={150} points={[]} series={[]} />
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
  const inbox = useQuery(discoveryInboxOptions(projectId));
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
  // The inbox decides whether a section shows, so the body waits for it.
  if (!data || (inbox.isPending && !inbox.isError)) return <DrawerGhost />;
  const notMeant = data.row?.notMeantToRank;
  return (
    <div className="pb-6">
      <DrawerVerdict data={data} />
      <DrawerSearch data={data} days={days} />
      <DrawerCrawls data={data} />
      <DrawerAi data={data} />
      <DrawerQueries data={data} />
      <section className="o-disc-sec o-disc-sec-flow" aria-label="Flow">
        <PageFlowStrip
          projectId={projectId}
          days={days}
          path={path}
          notMeantToRank={notMeant ? NOT_MEANT[notMeant] : null}
        />
      </section>
      <DrawerInsights items={insightsFor(inbox.data, path)} />
      <ChangeReads changes={data.changes} change={change} onChange={onChange} />
      <DrawerTimeline data={data} days={days} />
    </div>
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
