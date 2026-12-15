import type { ReactNode } from "react";
import { fmtInt, Panel, PanelHead, Seg } from "@/client/components/optic";
import { LoadError } from "@/client/features/settings/optic/layout";
import {
  AI_CHANNEL,
  TRAFFIC_RANGES,
  type TrafficRange,
} from "@/types/schemas/hub-traffic";
import { ChannelChart } from "./ChannelChart";
import { percent, type TrafficOverview } from "./trafficQueries";

// Seenly growth hub, Traffic (fork feature, see FORK-CHANGES.md): the
// summary at the top of the Traffic screen: sessions, the AI assistants'
// share, signups and how many of them no click explains, then sessions per
// day by channel.

function Metric({
  label,
  help,
  value,
  unit,
}: {
  label: string;
  help: string;
  value: ReactNode | undefined;
  unit?: ReactNode;
}) {
  return (
    <div className="o-metric" title={help}>
      <dt>{label}</dt>
      <dd>
        {value === undefined ? (
          <span className="o-ghost" style={{ width: 64, height: 24 }} />
        ) : (
          <>
            <span className="o-v">{value}</span>
            {unit ? <span className="o-u">{unit}</span> : null}
          </>
        )}
      </dd>
    </div>
  );
}

export function TrafficOverviewPanel({
  overview,
  days,
  onDays,
  error,
  onRetry,
  retrying,
}: {
  overview: TrafficOverview | undefined;
  days: TrafficRange;
  onDays: (days: TrafficRange) => void;
  error: unknown;
  onRetry: () => void;
  retrying: boolean;
}) {
  const sessions = overview?.channels.reduce(
    (total, row) => total + row.sessions,
    0,
  );
  const ai = overview?.channels.find((row) => row.channel === AI_CHANNEL);
  const signups = overview?.signups;
  const unknown = signups ? signups.noClickId + signups.unmatched : undefined;

  return (
    <Panel labelledBy="traffic-overview">
      <PanelHead
        id="traffic-overview"
        title="Visits by channel"
        actions={
          <Seg
            label="Period"
            size="sm"
            value={days}
            onChange={onDays}
            options={TRAFFIC_RANGES.map((value) => ({
              value,
              label: `${value} days`,
            }))}
          />
        }
      />
      <div className="px-(--o-pad) pb-(--o-pad)">
        {error && !overview ? (
          <LoadError
            error={error}
            fallback="Traffic could not be loaded."
            onRetry={onRetry}
            retrying={retrying}
          />
        ) : (
          <>
            <dl className="o-metrics mt-0">
              <Metric
                label="Sessions"
                help="Visits that started on the site in this range, from PostHog."
                value={sessions === undefined ? undefined : fmtInt(sessions)}
              />
              <Metric
                label="From AI assistants"
                help="Sessions whose referrer or utm_source is an AI assistant (ChatGPT, Claude, Perplexity, Gemini, ...)."
                value={overview ? fmtInt(ai?.sessions ?? 0) : undefined}
                unit={
                  sessions
                    ? `${percent(ai?.sessions ?? 0, sessions)} of sessions`
                    : null
                }
              />
              <Metric
                label="Signups"
                help="account_created events in this range, first per click_id."
                value={signups ? fmtInt(signups.signups) : undefined}
                unit={
                  signups ? `from ${fmtInt(signups.clicks)} CTA clicks` : null
                }
              />
              <Metric
                label="Unknown signups"
                help="Signups with no CTA click (click_id) in the 7 days before them: their channel and page are unknown."
                value={
                  signups && unknown !== undefined
                    ? signups.signups > 0
                      ? percent(unknown, signups.signups)
                      : "–"
                    : undefined
                }
                unit={
                  signups && unknown
                    ? `${fmtInt(unknown)} of ${fmtInt(signups.signups)}`
                    : null
                }
              />
            </dl>
            <div className="mt-5">
              {overview ? (
                <ChannelChart overview={overview} />
              ) : (
                <div
                  className="o-ghost"
                  style={{ height: 212, width: "100%" }}
                />
              )}
            </div>
            <p className="mt-3 min-h-4 text-xs leading-4 text-(--o-ink-2)">
              {!overview ? (
                <span className="o-ghost" style={{ width: 240 }} />
              ) : overview.aiSources.length > 0 ? (
                `AI assistants: ${overview.aiSources
                  .map((row) => `${row.label} ${fmtInt(row.sessions)}`)
                  .join(" · ")}`
              ) : (
                "No visits from AI assistants in this range."
              )}
            </p>
          </>
        )}
      </div>
    </Panel>
  );
}
