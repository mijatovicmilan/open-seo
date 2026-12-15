import { useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowSquareOutIcon,
  ChartLineIcon,
  XIcon,
} from "@phosphor-icons/react";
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
import { ChoiceMenu } from "@/client/features/charts/ChoiceMenu";
import { LoadError } from "@/client/features/settings/optic/layout";
import { safeHttpUrl } from "@/shared/safe-url";
import type { DiscoveryRange } from "@/types/schemas/hub-discovery";
import {
  discoveryPageOptions,
  SEVERITY_COLOR,
  shortDay,
  type DiscoveryPageData,
} from "./discoveryQueries";
import { BingState, GoogleState, VISIT_PARTS } from "./cells";

// Seenly growth hub, Discovery (fork feature, see FORK-CHANGES.md): one
// page's drawer, opened from the URL (?page=): its index state, the change
// read for an annotated day against same-type pages, and a timeline of the
// days anything touched it. Upstream's detail drawer frame (`sp-drawer` in
// the search-performance area styles), as Search Insights uses it.

type Day = DiscoveryPageData["timeline"][number];
const nil = <span className="o-nil">–</span>;
const count = (value: number) => (value ? fmtInt(value) : nil);

const CONFIDENCE_COLOR: Record<string, string> = {
  high: "var(--o-good)",
  medium: "var(--o-warn)",
  low: "var(--o-ink-3)",
  none: "var(--o-ink-3)",
};

const TIMELINE: GridColumn<Day>[] = [
  {
    id: "date",
    header: "Day",
    width: "64px",
    cell: (day) => <span className="o-tnum">{shortDay(day.date)}</span>,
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
        <span className="o-tnum">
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
    width: "64px",
    align: "end",
    hideBelow: 520,
    help: "Impressions in Google's AI features.",
    cell: (day) => count(day.aiImpressions),
  },
  {
    id: "visits",
    header: "Visits",
    width: "56px",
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
    width: "60px",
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
  {
    id: "events",
    header: "What happened",
    width: "minmax(120px, 1fr)",
    cell: (day) =>
      day.events.length ? (
        <span className="flex min-w-0 flex-col">
          {day.events.map((event, index) => (
            <span
              key={index}
              className="flex min-w-0 items-center gap-1.5"
              title={`${event.title} (${event.source})`}
            >
              <i
                className="o-dot"
                style={cssVars({ "--c": SEVERITY_COLOR[event.severity] ?? "" })}
              />
              <span className="truncate">{event.title}</span>
            </span>
          ))}
        </span>
      ) : null,
  },
];

const active = (day: Day) =>
  day.events.length > 0 ||
  day.crawl.ai + day.crawl.search + day.crawl.other > 0 ||
  day.search.impressions > 0 ||
  day.aiImpressions > 0 ||
  day.signups > 0 ||
  day.ctaClicks > 0 ||
  Object.values(day.visits).some((value) => value > 0);

function ChangeReads({
  data,
  onChange,
}: {
  data: DiscoveryPageData;
  onChange: (date: string) => void;
}) {
  const { dates, chosen, reads } = data.changes;
  if (dates.length === 0) {
    return (
      <SectionMessage compact icon={ChartLineIcon} title="No change to read">
        Releases, error spikes and Core Web Vitals changes on this page or the
        whole site show up here, each read against comparable pages.
      </SectionMessage>
    );
  }
  return (
    <section className="px-6 pt-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="o-sub-title m-0">What changed</h3>
        <ChoiceMenu
          label="Change"
          value={chosen ?? dates[0]?.date ?? ""}
          onChange={onChange}
          options={dates.map((entry) => ({
            value: entry.date,
            label: `${shortDay(entry.date)}: ${entry.titles.join(", ")}`,
          }))}
        />
      </div>
      {reads.length === 0 ? (
        <p className="mt-2 mb-0 text-[13px] text-(--o-ink-2)">
          Connect Search Console history or PostHog to read this change.
        </p>
      ) : (
        <ul className="m-0 mt-2 list-none space-y-2 p-0">
          {reads.map((entry) => (
            <li key={entry.metric} className="text-[13px] leading-5">
              <span className="flex items-center gap-1.5 text-xs text-(--o-ink-3)">
                <i
                  className="o-dot"
                  style={cssVars({
                    "--c": CONFIDENCE_COLOR[entry.read.confidence] ?? "",
                  })}
                />
                {entry.source} · {entry.read.confidence} confidence
              </span>
              <span className="text-(--o-ink)">{entry.summary}</span>
              {entry.read.reasons.length > 0 &&
              entry.read.confidence !== "none" ? (
                <span className="block text-xs text-(--o-ink-3)">
                  {entry.read.reasons.join(" ")}
                </span>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </section>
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
  const timeline = data?.timeline.filter(active) ?? [];
  return (
    <>
      <div className="flex flex-wrap items-center gap-2 px-6 pt-4">
        {data?.row ? (
          <>
            {data.sources.inspection ? <GoogleState row={data.row} /> : null}
            {data.sources.bing ? <BingState row={data.row} /> : null}
          </>
        ) : data ? (
          <span className="text-xs text-(--o-ink-2)">
            Nothing recorded for this page in the last {days} days.
          </span>
        ) : (
          <span className="o-ghost" style={{ width: 180 }} />
        )}
      </div>
      {data ? (
        <ChangeReads data={data} onChange={onChange} />
      ) : (
        <div className="px-6 pt-4" aria-hidden>
          <span className="o-ghost block" style={{ width: "70%" }} />
        </div>
      )}
      <section className="pt-4">
        <h3 className="o-sub-title m-0 px-6 pb-2">Last {days} days</h3>
        {data && timeline.length === 0 ? (
          <SectionMessage compact title="No activity in the range">
            No crawl, impression, visit or change landed on this page.
          </SectionMessage>
        ) : (
          <DataGrid
            label="Timeline"
            columns={TIMELINE}
            rows={timeline}
            getRowId={(day) => day.date}
            loading={data ? false : 6}
          />
        )}
      </section>
    </>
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
