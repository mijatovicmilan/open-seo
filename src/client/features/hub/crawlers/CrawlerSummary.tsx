import { RobotIcon } from "@phosphor-icons/react";
import {
  fmtInt,
  Panel,
  PanelHead,
  SectionMessage,
  Seg,
} from "@/client/components/optic";
import { LoadError } from "@/client/features/settings/optic/layout";
import {
  CRAWLER_RANGES,
  type CrawlerRange,
} from "@/types/schemas/hub-crawlers";
import { CrawlerChart, dayLabel } from "./CrawlerChart";
import { AI_KINDS, share, type CrawlerOverview } from "./crawlerQueries";

// Seenly growth hub, Crawlers (fork feature, see FORK-CHANGES.md): the
// screen's summary: how much crawling, how much of it AI, what came back,
// and the days stacked by kind of bot. When the stored days start inside
// the range (a new zone is backfilled over a few runs), it says so.

const STATUS_SHOWN = ["2xx", "3xx", "4xx", "5xx"] as const;
const STATUS_LABEL = {
  "2xx": "OK",
  "3xx": "Redirected",
  "4xx": "Client errors",
  "5xx": "Server errors",
} as const;

const RETENTION =
  "Cloudflare's Free plan keeps 31 days of request data, so the longest range is 28 days.";

/** What the range really covers, and why it stops at 28 days. */
function coverageNote(data: CrawlerOverview): string {
  const { dataFrom, loading } = data.coverage;
  if (!dataFrom || dataFrom <= data.range.from) return RETENTION;
  const from = dayLabel(dataFrom);
  return loading
    ? `Data from ${from}; older days are still loading. ${RETENTION}`
    : `Cloudflare has crawler data from ${from} on. ${RETENTION}`;
}

function Metric({
  label,
  value,
  unit,
  bad = false,
}: {
  label: string;
  value: number | null;
  unit?: string;
  bad?: boolean;
}) {
  return (
    <div className="o-metric">
      <dt>{label}</dt>
      <dd>
        {value === null ? (
          <span className="o-v">
            {/* Inline, so the number's line box holds its height. */}
            <span
              className="o-ghost"
              style={{ display: "inline-block", width: 56, height: 14 }}
            />
          </span>
        ) : (
          <span
            className="o-v"
            style={bad ? { color: "var(--o-bad)" } : undefined}
          >
            {fmtInt(value)}
          </span>
        )}
        {unit && value !== null ? <span className="o-u">{unit}</span> : null}
      </dd>
    </div>
  );
}

export function CrawlerSummary({
  data,
  error,
  onRetry,
  retrying,
  days,
  onDays,
}: {
  data: CrawlerOverview | undefined;
  error: unknown;
  onRetry: () => void;
  retrying: boolean;
  days: CrawlerRange;
  onDays: (days: CrawlerRange) => void;
}) {
  const total = data?.requests ?? null;
  const daily = data?.daily ?? [];
  const sumKinds = (kinds: readonly string[]) =>
    data
      ? data.bots
          .filter((bot) => kinds.includes(bot.kind))
          .reduce((sum, bot) => sum + bot.requests, 0)
      : null;
  const ai = sumKinds(AI_KINDS);
  const search = sumKinds(["search_engine"]);
  const errors = data ? data.status["4xx"] + data.status["5xx"] : null;
  const dataFrom = data?.coverage.dataFrom ?? null;
  const partial = data && dataFrom && dataFrom > data.range.from;

  return (
    <Panel labelledBy="crawler-summary">
      <PanelHead
        id="crawler-summary"
        title="Crawler requests"
        actions={
          <Seg
            size="sm"
            label="Range"
            value={days}
            onChange={onDays}
            options={CRAWLER_RANGES.map((value) => ({
              value,
              label: `${value} days`,
            }))}
          />
        }
      />
      {error && !data ? (
        <LoadError
          error={error}
          fallback="Crawler data could not be loaded."
          onRetry={onRetry}
          retrying={retrying}
        />
      ) : data && !data.hasData ? (
        <SectionMessage
          icon={RobotIcon}
          title="No crawler requests yet"
          divider
        >
          Cloudflare is connected. The hourly sync fills this in with the 31
          days Cloudflare keeps; Refresh now under Integrations → Sources runs
          it at once.
        </SectionMessage>
      ) : (
        <div className="px-(--o-pad) pb-(--o-pad)">
          <dl className="o-metrics mt-0!">
            <Metric
              label="Crawler requests"
              value={total}
              unit={partial ? `since ${dayLabel(dataFrom)}` : `in ${days} days`}
            />
            <Metric
              label="AI crawlers"
              value={ai}
              unit={ai !== null && total ? share(ai, total) : undefined}
            />
            <Metric
              label="Search engines"
              value={search}
              unit={search !== null && total ? share(search, total) : undefined}
            />
            <Metric
              label="Errors (4xx, 5xx)"
              value={errors}
              unit={errors !== null && total ? share(errors, total) : undefined}
              bad={(errors ?? 0) > 0}
            />
          </dl>
          <p className="mt-3 mb-4 flex flex-wrap gap-x-5 gap-y-1 text-xs text-(--o-ink-2)">
            {STATUS_SHOWN.map((cls) => {
              const count = data?.status[cls] ?? 0;
              const bad = (cls === "4xx" || cls === "5xx") && count > 0;
              return (
                <span
                  key={cls}
                  style={bad ? { color: "var(--o-bad)" } : undefined}
                >
                  <b className="font-semibold tabular-nums">{cls}</b>{" "}
                  {STATUS_LABEL[cls]}: {data ? fmtInt(count) : "–"}
                </span>
              );
            })}
          </p>
          <CrawlerChart
            daily={daily}
            today={data?.range.to ?? ""}
            loading={!data}
          />
          <p className="mt-3 text-xs leading-4 text-(--o-ink-2)">
            {data ? coverageNote(data) : RETENTION}
          </p>
        </div>
      )}
    </Panel>
  );
}
