import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { CurrencyCircleDollarIcon, WarningIcon } from "@phosphor-icons/react";
import {
  btnClass,
  Panel,
  SectionMessage,
  Seg,
} from "@/client/components/optic";
import { LoadError } from "@/client/features/settings/optic/layout";
import {
  HUB_REVENUE_RANGES,
  type HubRevenueRange,
} from "@/types/schemas/hub-revenue";
import { HubScreen } from "../HubScreen";
import type { HubSource } from "../hubQueries";
import { SANDBOX_TITLE } from "../hubStatus";
import { RevenueBoard } from "../revenue/RevenueBoard";
import { GainsPanel, TrialPanel } from "../revenue/RevenueBreakdowns";
import { hubRevenueOptions } from "../revenue/revenueQueries";
import { SourceState } from "../viz/SourceState";
import {
  currenciesOf,
  dayTotals,
  periodTotals,
  providerTotals,
} from "../revenue/revenueSummary";
import {
  RevenueDaysPanel,
  RevenueProvidersPanel,
} from "../revenue/RevenueTables";

// Seenly growth hub, area E (fork feature, see FORK-CHANGES.md): the
// Revenue screen. HubScreen shows the Connect state until Paddle or
// RevenueCat is connected; this is the content after that: a sandbox
// banner when a source reads test data, six numbers with the chosen one's
// trend, gains against losses and trial → paid, then the evidence per
// source and per day.

/** The day `days` after `day` (negative for before), YYYY-MM-DD. */
const addDay = (day: string, days: number) =>
  new Date(Date.parse(`${day}T00:00:00Z`) + days * 86_400_000)
    .toISOString()
    .slice(0, 10);

function SyncProblem({
  projectId,
  failing,
  page,
}: {
  projectId: string;
  failing: HubSource;
  /** The whole screen (nothing read yet) or a notice above the data. */
  page: boolean;
}) {
  return (
    <Panel>
      <SectionMessage
        size={page ? "page" : undefined}
        compact={!page}
        tone={page ? "bad" : "warn"}
        icon={WarningIcon}
        title={
          page
            ? `${failing.label} could not be read`
            : `${failing.label}'s last read failed`
        }
        actions={
          <Link
            to="/p/$projectId/settings/integrations"
            params={{ projectId }}
            hash="sources"
            className={btnClass(page ? "primary" : "secondary", "sm")}
          >
            Open Sources
          </Link>
        }
      >
        {failing.lastRun?.message ?? "The last run failed."}
      </SectionMessage>
    </Panel>
  );
}

function RevenueContent({
  projectId,
  connected,
  days,
  setDays,
}: {
  projectId: string;
  connected: HubSource[];
  days: HubRevenueRange;
  setDays: (days: HubRevenueRange) => void;
}) {
  const [picked, setPicked] = useState<string | null>(null);
  const query = useQuery(hubRevenueOptions(projectId, days));
  const data = query.data;
  const failing = connected.find(
    (source) => source.lastRun?.status === "error",
  );
  const neverRead = connected.every((source) => !source.lastSuccessAt);
  // Billing sources read from their sandbox: their numbers are test data.
  const sandboxed = connected.filter((source) => source.testData);

  if (query.isError && !data) {
    return (
      <Panel>
        <LoadError
          error={query.error}
          fallback="Revenue could not be loaded."
          onRetry={() => void query.refetch()}
          retrying={query.isFetching}
        />
      </Panel>
    );
  }
  if (data && data.rows.length === 0 && neverRead) {
    if (failing)
      return <SyncProblem projectId={projectId} failing={failing} page />;
    return (
      <Panel>
        <SourceState
          kind="syncing"
          source={connected.map((source) => source.label).join(" and ")}
          title="Waiting for the first read"
        >
          {connected.length > 1 ? "They are" : "It is"} read every hour; the
          first read brings in the last 400 days.
        </SourceState>
      </Panel>
    );
  }

  const rows = data?.rows ?? [];
  const current = data ? rows.filter((row) => row.date >= data.from) : [];
  const currencies = currenciesOf(rows);
  const currency =
    picked && currencies.includes(picked) ? picked : (currencies[0] ?? "USD");
  const daily = data ? dayTotals(rows, data.from, data.to, currency) : [];
  const previousDaily = data
    ? dayTotals(rows, data.previousFrom, addDay(data.from, -1), currency)
    : [];
  const providers = data ? providerTotals(current, data.to, currency) : [];

  return (
    <>
      {failing ? (
        <SyncProblem projectId={projectId} failing={failing} page={false} />
      ) : null}
      {sandboxed.length > 0 ? (
        <Panel>
          <SourceState
            kind="sandbox"
            compact
            source={sandboxed.map((source) => source.label).join(" and ")}
            title={
              sandboxed.length === connected.length
                ? "Sandbox: every number here is test data"
                : `${sandboxed.map((source) => source.label).join(" and ")} ${sandboxed.length === 1 ? "reads its" : "read their"} sandbox`
            }
          >
            {SANDBOX_TITLE}
          </SourceState>
        </Panel>
      ) : null}
      <div className="o-biz-bar">
        <span className="o-biz-bar-note">
          Changes vs the previous {days} days
        </span>
        {currencies.length > 1 ? (
          <Seg
            label="Currency"
            size="sm"
            value={currency}
            onChange={setPicked}
            options={currencies.map((code) => ({ value: code, label: code }))}
          />
        ) : null}
        <Seg
          label="Period"
          size="sm"
          value={days}
          onChange={setDays}
          options={HUB_REVENUE_RANGES.map((value) => ({
            value,
            label: `${value} days`,
          }))}
        />
      </div>
      <RevenueBoard
        sources={connected}
        days={days}
        currency={currency}
        totals={data ? periodTotals(daily) : undefined}
        previousTotals={data ? periodTotals(previousDaily) : undefined}
        daily={daily}
        previousDaily={previousDaily}
        today={data?.to ?? ""}
      />
      <div className="o-viz-grid">
        <GainsPanel daily={daily} loading={!data} />
        <TrialPanel
          totals={data ? periodTotals(daily) : undefined}
          currency={currency}
        />
      </div>
      {/* Decided by what is connected, not by the answer, so the panel
          holds its place while the numbers load. */}
      {connected.length > 1 ? (
        <RevenueProvidersPanel
          providers={providers}
          currency={currency}
          loading={!data}
          testProviders={sandboxed.map((source) => source.id)}
        />
      ) : null}
      {!data || rows.length > 0 ? (
        <RevenueDaysPanel daily={daily} currency={currency} loading={!data} />
      ) : null}
    </>
  );
}

export function RevenueScreen({
  projectId,
  days,
  onDays,
}: {
  projectId: string;
  days: HubRevenueRange;
  onDays: (days: HubRevenueRange) => void;
}) {
  return (
    <HubScreen
      projectId={projectId}
      area="revenue"
      title="Revenue"
      description="New subscriptions, trials, revenue and refunds per day."
      icon={CurrencyCircleDollarIcon}
      connectText="Connect Paddle for website subscriptions or RevenueCat for app subscriptions."
    >
      {(connected) => (
        <RevenueContent
          projectId={projectId}
          connected={connected}
          days={days}
          setDays={onDays}
        />
      )}
    </HubScreen>
  );
}
