import { CaretRightIcon } from "@phosphor-icons/react";
import {
  cssVars,
  DataGrid,
  fmtInt,
  type GridColumn,
} from "@/client/components/optic";
import { VISIT_PARTS } from "./cells";
import {
  SEVERITY_COLOR,
  shortDay,
  type DiscoveryPageData,
} from "./discoveryQueries";

// Seenly growth hub, Discovery (fork feature, see FORK-CHANGES.md): the
// page drawer's daily log, folded at the bottom: each day anything touched
// the page, with what happened on it (releases, errors, index and Core Web
// Vitals changes) and its numbers.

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

export function DrawerTimeline({
  data,
  days,
}: {
  data: DiscoveryPageData;
  days: number;
}) {
  const timeline = data.timeline.filter(active);
  return (
    <details className="o-disc-log">
      <summary>
        <CaretRightIcon aria-hidden />
        Daily log
        <span className="o-disc-sec-n">
          {timeline.length === 0
            ? `nothing in ${days} days`
            : `${fmtInt(timeline.length)} active ${timeline.length === 1 ? "day" : "days"}`}
        </span>
      </summary>
      {timeline.length > 0 ? (
        <div className={GROWING_ROWS}>
          <DataGrid
            label="Timeline"
            columns={TIMELINE}
            rows={timeline}
            getRowId={(day) => day.date}
          />
        </div>
      ) : null}
    </details>
  );
}
