import { reverse } from "remeda";
import { useState } from "react";
import {
  DataGrid,
  fmtInt,
  Pager,
  PanelHead,
  type GridColumn,
} from "@/client/components/optic";
import {
  formatMoney,
  type ProviderTotals,
  type RevenueDayTotals,
  type RevenueTotals,
} from "./revenueSummary";
import { SANDBOX_LABEL, SANDBOX_TITLE } from "../hubStatus";

// Seenly growth hub, area E (fork feature, see FORK-CHANGES.md): the
// Revenue screen's evidence: each day (newest first) and, when more than
// one billing provider reports, each provider's share.

const PAGE_SIZE = 30;

const PROVIDER_LABEL: Record<string, string> = {
  paddle: "Paddle (website)",
  revenuecat: "RevenueCat (apps)",
  stripe: "Stripe",
};

function metricColumns<T extends RevenueTotals>(
  currency: string,
): GridColumn<T>[] {
  return [
    {
      id: "newTrials",
      header: "New trials",
      width: "minmax(88px, 1fr)",
      align: "end",
      cell: (row) => fmtInt(row.newTrials),
    },
    {
      id: "newSubscriptions",
      header: "New subscriptions",
      width: "minmax(120px, 1fr)",
      align: "end",
      hideBelow: 560,
      cell: (row) => fmtInt(row.newSubscriptions),
    },
    {
      id: "trialConversions",
      header: "From trials",
      help: "New subscriptions that started as a trial.",
      width: "minmax(88px, 1fr)",
      align: "end",
      hideBelow: 720,
      cell: (row) => fmtInt(row.trialConversions),
    },
    {
      id: "revenue",
      header: `Revenue (${currency})`,
      help: "What customers paid, without tax, before refunds.",
      width: "minmax(112px, 1fr)",
      align: "end",
      cell: (row) => formatMoney(row.revenue, currency),
    },
    {
      id: "refunds",
      header: "Refunds",
      width: "minmax(96px, 1fr)",
      align: "end",
      hideBelow: 560,
      cell: (row) =>
        row.refundCount > 0
          ? `${formatMoney(row.refunds, currency)} (${fmtInt(row.refundCount)})`
          : "–",
    },
    {
      id: "active",
      header: "Active",
      help: "Paying subscriptions at the end of the day, trials not included.",
      width: "minmax(72px, 1fr)",
      align: "end",
      hideBelow: 480,
      cell: (row) => fmtInt(row.activeSubscriptions),
    },
  ];
}

const dayText = (date: string) =>
  new Date(`${date}T00:00:00Z`).toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });

export function RevenueDaysPanel({
  daily,
  currency,
  loading,
}: {
  /** Oldest first, as the chart reads them. */
  daily: RevenueDayTotals[];
  currency: string;
  loading: boolean;
}) {
  const [page, setPage] = useState(1);
  const newest = reverse(daily);
  const pageCount = Math.max(1, Math.ceil(newest.length / PAGE_SIZE));
  const current = Math.min(page, pageCount);
  const rows = newest.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE);
  const columns: GridColumn<RevenueDayTotals>[] = [
    {
      id: "date",
      header: "Day (UTC)",
      width: "minmax(132px, 1.4fr)",
      cell: (row) => dayText(row.date),
    },
    ...metricColumns<RevenueDayTotals>(currency),
  ];
  return (
    <section className="o-panel o-thick o-cast" aria-labelledby="hub-rev-days">
      <PanelHead id="hub-rev-days" title="By day" />
      <DataGrid
        label="Revenue by day"
        columns={columns}
        rows={rows}
        getRowId={(row) => row.date}
        loading={loading ? 8 : false}
      />
      {pageCount > 1 ? (
        <footer className="o-res-foot">
          <span className="o-tnum">
            {fmtInt(newest.length)} days, newest first
          </span>
          <div className="o-right">
            <Pager page={current} pageCount={pageCount} onPage={setPage} />
          </div>
        </footer>
      ) : null}
    </section>
  );
}

export function RevenueProvidersPanel({
  providers,
  currency,
  loading,
  testProviders,
}: {
  providers: ProviderTotals[];
  currency: string;
  loading: boolean;
  /** Providers read from their sandbox. */
  testProviders: string[];
}) {
  const columns: GridColumn<ProviderTotals>[] = [
    {
      id: "provider",
      header: "Source",
      width: "minmax(132px, 1.4fr)",
      cell: (row) => (
        <span className="flex min-w-0 items-center gap-2">
          <span className="truncate">
            {PROVIDER_LABEL[row.provider] ?? row.provider}
          </span>
          {testProviders.includes(row.provider) ? (
            <span
              className="o-ws-status shrink-0"
              data-tone="warn"
              title={SANDBOX_TITLE}
            >
              {SANDBOX_LABEL}
            </span>
          ) : null}
        </span>
      ),
    },
    ...metricColumns<ProviderTotals>(currency),
  ];
  return (
    <section
      className="o-panel o-thick o-cast"
      aria-labelledby="hub-rev-providers"
    >
      <PanelHead id="hub-rev-providers" title="By source" />
      <DataGrid
        label="Revenue by source"
        columns={columns}
        rows={providers}
        getRowId={(row) => row.provider}
        loading={loading ? 2 : false}
      />
    </section>
  );
}
