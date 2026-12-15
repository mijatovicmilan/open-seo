import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import {
  ClockIcon,
  CurrencyCircleDollarIcon,
  WarningIcon,
} from "@phosphor-icons/react";
import { btnClass, Panel, SectionMessage } from "@/client/components/optic";
import { LoadError } from "@/client/features/settings/optic/layout";
import type { HubRevenueRange } from "@/types/schemas/hub-revenue";
import { HubScreen } from "../HubScreen";
import type { HubSource } from "../hubQueries";
import { RevenueOverview } from "../revenue/RevenueOverview";
import { hubRevenueOptions } from "../revenue/revenueQueries";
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
// RevenueCat is connected; this is the content after that.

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
  const testData =
    sandboxed.length === 0
      ? null
      : {
          only: sandboxed.length === connected.length,
          labels: sandboxed.map((source) => source.label),
        };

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
        <SectionMessage
          size="page"
          icon={ClockIcon}
          title="Waiting for the first read"
        >
          {connected.map((source) => source.label).join(" and ")}{" "}
          {connected.length > 1 ? "are" : "is"} read every hour. The first read
          brings in the last 400 days.
        </SectionMessage>
      </Panel>
    );
  }

  const rows = data?.rows ?? [];
  const currencies = currenciesOf(rows);
  const currency =
    picked && currencies.includes(picked) ? picked : (currencies[0] ?? "USD");
  const daily = data ? dayTotals(rows, data.from, data.to, currency) : [];
  const providers = data ? providerTotals(rows, data.to, currency) : [];

  return (
    <>
      {failing ? (
        <SyncProblem projectId={projectId} failing={failing} page={false} />
      ) : null}
      <RevenueOverview
        days={days}
        setDays={setDays}
        currency={currency}
        currencies={currencies}
        setCurrency={setPicked}
        totals={data ? periodTotals(daily) : undefined}
        daily={daily}
        today={data?.to ?? ""}
        testData={testData}
      />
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
