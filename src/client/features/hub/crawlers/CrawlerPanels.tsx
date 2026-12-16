import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { cssVars, Panel, PanelHead, Seg } from "@/client/components/optic";
import { InfoTip } from "@/client/features/dashboard/parts";
import { fmtCount } from "../viz/format";
import { TrendChart } from "../viz/TrendChart";
import type { CrawlerOverview } from "./crawlerQueries";

// Seenly growth hub, Crawlers (fork feature, see FORK-CHANGES.md): what
// crawlers got back per day, by status class, and how many AI crawls each
// AI operator made for every visit its assistant sent. The operators' reads
// add up to the AI crawlers tile: past the first rows they share one.

const STATUS_SERIES = [
  { key: "2xx", label: "2xx OK", color: "var(--o-chart-good)" },
  { key: "3xx", label: "3xx Redirect", color: "var(--o-chart-1)" },
  { key: "4xx", label: "4xx Client error", color: "var(--o-chart-warn)" },
  { key: "5xx", label: "5xx Server error", color: "var(--o-chart-bad)" },
];

export function StatusPanel({ data }: { data: CrawlerOverview | undefined }) {
  const [mode, setMode] = useState<"count" | "share">("count");
  return (
    <Panel className="o-viz-card" labelledBy="crawler-status">
      <PanelHead
        id="crawler-status"
        title="Responses"
        actions={
          <Seg
            size="sm"
            label="Show responses as"
            value={mode}
            onChange={setMode}
            options={[
              { value: "count", label: "Count" },
              { value: "share", label: "Share" },
            ]}
          />
        }
      />
      <div className="o-hubc-chart">
        <TrendChart
          stacked
          percent={mode === "share"}
          height={220}
          loading={!data}
          label="Responses by status class per day"
          // A class with no requests would draw its line along the top.
          series={STATUS_SERIES.filter((entry) =>
            (data?.daily ?? []).some(
              (day) => day.status[entry.key as keyof typeof day.status] > 0,
            ),
          )}
          points={(data?.daily ?? []).map((day) => ({
            date: day.date,
            values: { ...day.status },
            partial: day.date === data?.range.to,
          }))}
          empty="No crawler requests in the range."
        />
      </div>
    </Panel>
  );
}

/** Operators listed; the panel keeps this many rows' height. */
const ROWS = 7;

export function AiReadsPanel({
  data,
  projectId,
  trafficConnected,
  selectedOperator,
}: {
  data: CrawlerOverview | undefined;
  projectId: string;
  trafficConnected: boolean;
  selectedOperator: string | null;
}) {
  const all = data?.aiOperators ?? [];
  const cut = all.length > ROWS ? ROWS - 1 : all.length;
  const rest = all.slice(cut);
  const rows =
    rest.length > 0
      ? [
          ...all.slice(0, cut),
          {
            operator: "",
            label: `${rest.length} more`,
            crawls: rest.reduce((sum, row) => sum + row.crawls, 0),
            visits: rest.reduce((sum, row) => sum + row.visits, 0),
          },
        ]
      : all;
  const max = Math.max(1, ...rows.map((row) => row.crawls));
  const probablyAi = data?.totals.probablyAi ?? 0;
  return (
    <Panel className="o-viz-card" labelledBy="crawler-ai-reads">
      <PanelHead
        id="crawler-ai-reads"
        title="AI reads vs AI visits"
        actions={
          <InfoTip label="About AI reads vs AI visits">
            <p>
              AI crawls (training, AI search and user fetches) per operator,
              next to the visits its assistant sent: ChatGPT for OpenAI,
              Perplexity, Claude and the rest, from PostHog. The reads add up
              to the AI crawlers tile; bots that only look like AI have no
              known operator and are left out.
            </p>
            <p>
              Reads per visit is what each operator takes for every visit it
              gives back. Crawls count UTC days, visits PostHog&apos;s days.
            </p>
          </InfoTip>
        }
      />
      {!data ? (
        <div className="o-hubc-ops-body" aria-busy>
          <div className="o-hubc-ops-head" />
          <ul className="o-hubc-ops">
            {[72, 60, 50, 42, 34, 28, 22].map((width) => (
              <li key={width}>
                <span className="o-ghost" style={{ width: `${width}%` }} />
              </li>
            ))}
          </ul>
        </div>
      ) : rows.length === 0 ? (
        <p className="o-viz-rank-empty">No AI crawls or AI visits yet.</p>
      ) : (
        <div className="o-hubc-ops-body">
          <div className="o-hubc-ops-head" aria-hidden>
            <span>Operator</span>
            <span>Reads</span>
            <span>Visits</span>
            <span>Reads / visit</span>
          </div>
          <ul className="o-hubc-ops">
            {rows.map((row) => (
              <li
                key={row.operator || "rest"}
                data-on={
                  row.operator && row.operator === selectedOperator
                    ? ""
                    : undefined
                }
                title={
                  row.operator
                    ? undefined
                    : rest.map((entry) => entry.label).join(", ")
                }
              >
                <span
                  className="o-viz-rank-bar"
                  style={cssVars({ "--w": `${(row.crawls / max) * 100}%` })}
                  aria-hidden
                />
                <span className="o-hubc-ops-name" title={row.label}>
                  {row.label}
                </span>
                <span className="o-tnum">{fmtCount(row.crawls)}</span>
                <span className="o-tnum">
                  {trafficConnected ? fmtCount(row.visits) : "–"}
                </span>
                <span className="o-tnum o-hubc-ops-ratio">
                  {!trafficConnected || row.crawls === 0
                    ? "–"
                    : row.visits === 0
                      ? "No visits"
                      : fmtCount(Math.round(row.crawls / row.visits))}
                </span>
              </li>
            ))}
          </ul>
          {probablyAi > 0 ? (
            <p className="o-hubc-note">
              Left out: {fmtCount(probablyAi)} requests from bots that only
              look like AI.
            </p>
          ) : null}
          {!trafficConnected ? (
            <p className="o-hubc-note">
              <Link
                to="/p/$projectId/settings/integrations"
                params={{ projectId }}
                hash="source-posthog_traffic"
              >
                Connect PostHog
              </Link>{" "}
              to see the visits AI assistants send.
            </p>
          ) : null}
        </div>
      )}
    </Panel>
  );
}
