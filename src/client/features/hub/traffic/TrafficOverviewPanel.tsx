import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { fmtInt, Panel, PanelHead, Seg } from "@/client/components/optic";
import { LoadError } from "@/client/features/settings/optic/layout";
import {
  AI_CHANNEL,
  TRAFFIC_RANGES,
  type TrafficRange,
} from "@/types/schemas/hub-traffic";
import { ChannelChart } from "./ChannelChart";
import { needHref } from "../hubQueries";
import {
  percent,
  type FlowPeople,
  type TrafficOverview,
} from "./trafficQueries";

// Seenly growth hub, Traffic (fork feature, see FORK-CHANGES.md): the
// summary at the top of the Traffic screen: sessions, the AI assistants'
// share, clicks and signups as the flow counts them (so they agree with
// Flow and the dashboard), then sessions per day by channel.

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
      {/* As tall as a number, so the ghost holds its place. */}
      <dd className="min-h-8">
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

/** Clicks as the flow counts them: site events with a click_id, or the
 *  PostHog key events standing in until one arrives. */
function ClicksMetric({ people }: { people: FlowPeople | null | undefined }) {
  const clicked = people?.clicked;
  return (
    <Metric
      label="Clicks"
      help="Site events with a click_id in this range, first per click_id. Until one arrives, the PostHog key events stand in, as on Flow and the dashboard."
      value={
        people === undefined
          ? undefined
          : !clicked || clicked.value === null
            ? "–"
            : fmtInt(clicked.value)
      }
      unit={clicked?.fallback ? "key events" : null}
    />
  );
}

function SignupsMetric({ people }: { people: FlowPeople | null | undefined }) {
  const signedUp = people?.signedUp;
  const unknown =
    signedUp?.metrics.find((metric) => metric.key === "unknown_share")?.value ??
    null;
  return (
    <Metric
      label="Signups"
      help="account_created events in this range, first per click_id. Unknown: no click_id, or no click in the 7 days before."
      value={
        people === undefined
          ? undefined
          : !signedUp || signedUp.value === null
            ? "–"
            : fmtInt(signedUp.value)
      }
      unit={
        signedUp?.value && unknown !== null
          ? `${Math.round(unknown * 100)}% unknown`
          : null
      }
    />
  );
}

/** How clicks and signups are counted right now, in the words Flow and
 *  the dashboard use: the key-event fallback, why signups are empty and
 *  where to set them up. Holds its lines while the flow loads. */
function AttributionLine({
  projectId,
  people,
}: {
  projectId: string;
  people: FlowPeople | null | undefined;
}) {
  const clicked = people?.clicked;
  const signedUp = people?.signedUp;
  const empty = signedUp?.empty ?? clicked?.empty ?? null;
  return (
    <p className="mt-3 min-h-4 text-xs leading-4 text-(--o-ink-2) max-md:min-h-12">
      {people === undefined ? (
        <span className="o-ghost" style={{ width: "min(420px, 80%)" }} />
      ) : people === null ? (
        "Clicks and signups could not be read."
      ) : (
        <>
          {clicked?.fallback && clicked.value !== null
            ? `${fmtInt(clicked.value)} key-event clicks · fallback until click_id arrives. `
            : null}
          {empty ? (
            <>
              {empty.reason}{" "}
              {empty.href ? (
                <Link
                  to={needHref(projectId, empty.href)}
                  className="text-(--o-accent-text) hover:underline"
                >
                  {empty.fix}
                </Link>
              ) : null}
            </>
          ) : clicked?.fallback ? null : (
            "Clicks are site events with a click_id; each signup is credited to its click when the click came at most 7 days before."
          )}
        </>
      )}
    </p>
  );
}

export function TrafficOverviewPanel({
  projectId,
  overview,
  people,
  days,
  onDays,
  error,
  onRetry,
  retrying,
}: {
  projectId: string;
  overview: TrafficOverview | undefined;
  people: FlowPeople | null | undefined;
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
              <ClicksMetric people={people} />
              <SignupsMetric people={people} />
            </dl>
            <AttributionLine projectId={projectId} people={people} />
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
