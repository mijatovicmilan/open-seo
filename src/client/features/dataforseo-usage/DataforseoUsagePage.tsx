import { useId } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ReceiptIcon } from "@phosphor-icons/react";
import {
  DataGrid,
  SectionMessage,
  Switch,
  type GridColumn,
} from "@/client/components/optic";
import {
  GhostRows,
  LoadError,
  Row,
  Section,
} from "@/client/features/settings/optic/layout";
import { creditFeatureLabel } from "@/shared/billing-credit-features";
import {
  getDataforseoUsage,
  setDataforseoAutomaticCalls,
} from "@/serverFunctions/dataforseo-usage";

// Fork feature (FORK-CHANGES.md): what this install's DataForSEO calls cost.

// Most calls cost fractions of a cent, so show up to four decimals.
const usd = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  minimumFractionDigits: 2,
  maximumFractionDigits: 4,
});

const time = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  hour: "numeric",
  minute: "2-digit",
});

type Usage = Awaited<ReturnType<typeof getDataforseoUsage>>;
type FeatureRow = Usage["byFeature"][number];
type EndpointRow = Usage["byEndpoint"][number];
type CallRow = Usage["recent"][number];

const calls = (row: { calls: number }) => row.calls.toLocaleString();
const cost = (row: { costUsd: number }) => usd.format(row.costUsd);
const endpoint = (row: { endpoint: string }) => (
  <span className="truncate font-mono text-xs" title={row.endpoint}>
    {row.endpoint}
  </span>
);
const project = (row: { projectName: string | null }) =>
  row.projectName ?? <span className="o-nil">–</span>;

const FEATURE_COLUMNS: GridColumn<FeatureRow>[] = [
  {
    id: "feature",
    header: "Feature",
    width: "minmax(160px, 1fr)",
    cell: (row) => creditFeatureLabel(row.feature),
  },
  { id: "calls", header: "Calls", width: "88px", align: "end", cell: calls },
  { id: "cost", header: "Cost", width: "104px", align: "end", cell: cost },
];

const ENDPOINT_COLUMNS: GridColumn<EndpointRow>[] = [
  {
    id: "endpoint",
    header: "Endpoint",
    width: "minmax(200px, 1.4fr)",
    cell: endpoint,
  },
  {
    id: "project",
    header: "Project",
    width: "minmax(120px, 1fr)",
    hideBelow: 640,
    cell: project,
  },
  { id: "calls", header: "Calls", width: "88px", align: "end", cell: calls },
  { id: "cost", header: "Cost", width: "104px", align: "end", cell: cost },
];

const CALL_COLUMNS: GridColumn<CallRow>[] = [
  {
    id: "time",
    header: "Time",
    width: "136px",
    cell: (row) => (
      <span className="o-tnum whitespace-nowrap">
        {time.format(new Date(row.createdAt))}
      </span>
    ),
  },
  {
    id: "feature",
    header: "Feature",
    width: "minmax(120px, 1fr)",
    cell: (row) => creditFeatureLabel(row.feature),
  },
  {
    id: "endpoint",
    header: "Endpoint",
    width: "minmax(180px, 1.4fr)",
    hideBelow: 720,
    cell: endpoint,
  },
  {
    id: "project",
    header: "Project",
    width: "minmax(100px, 0.8fr)",
    hideBelow: 860,
    cell: project,
  },
  { id: "cost", header: "Cost", width: "96px", align: "end", cell: cost },
];

export function DataforseoUsagePage() {
  const query = useQuery({
    queryKey: ["dataforseoUsage"],
    queryFn: () => getDataforseoUsage(),
  });
  const usage = query.data;
  const days = usage?.windowDays ?? 30;
  return (
    <>
      <Section
        title="DataForSEO usage"
        description={`What OpenSEO's DataForSEO calls cost in the last ${days} days, as DataForSEO reported each one. Calls that fail without a charge, such as on an empty balance, are not listed.`}
      >
        {query.isError ? (
          <LoadError
            error={query.error}
            fallback="Could not load DataForSEO usage"
            onRetry={() => void query.refetch()}
            retrying={query.isFetching}
          />
        ) : null}
        {usage ? (
          <>
            <dl className="grid gap-4 py-2 sm:grid-cols-3">
              <Stat
                label="Balance"
                value={
                  usage.balanceUsd === null
                    ? "Unavailable"
                    : usd.format(usage.balanceUsd)
                }
              />
              <Stat
                label={`Spent, ${days} days`}
                value={usd.format(usage.totalCostUsd)}
              />
              <Stat
                label={`Calls, ${days} days`}
                value={usage.totalCalls.toLocaleString()}
              />
            </dl>
            <AutomaticCallsSwitch enabled={!usage.automaticCallsOff} />
          </>
        ) : query.isPending ? (
          <GhostRows rows={2} label="Loading DataForSEO usage" />
        ) : null}
      </Section>

      {!usage ? null : usage.recent.length === 0 ? (
        <Section title="Calls">
          <SectionMessage
            icon={ReceiptIcon}
            title="No DataForSEO calls logged yet"
            compact
          >
            Each paid call is logged from now on, with what it was for and what
            it cost.
          </SectionMessage>
        </Section>
      ) : (
        <>
          <Section title="By feature" count={usage.byFeature.length} flush>
            <DataGrid
              label="Cost by feature"
              columns={FEATURE_COLUMNS}
              rows={usage.byFeature}
              getRowId={(row) => row.feature}
            />
          </Section>
          <Section
            title="By endpoint and project"
            count={usage.byEndpoint.length}
            flush
          >
            <DataGrid
              label="Cost by endpoint and project"
              columns={ENDPOINT_COLUMNS}
              rows={usage.byEndpoint}
              getRowId={(row) =>
                `${row.feature}:${row.endpoint}:${row.projectId}`
              }
            />
          </Section>
          <Section title="Latest calls" count={usage.recent.length} flush>
            <DataGrid
              label="Latest calls"
              columns={CALL_COLUMNS}
              rows={usage.recent}
              getRowId={(row) => row.id}
            />
          </Section>
        </>
      )}
    </>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-(--o-ink-2)">{label}</dt>
      <dd className="mt-1 text-2xl leading-8 font-semibold tracking-tight tabular-nums">
        {value}
      </dd>
    </div>
  );
}

function AutomaticCallsSwitch({ enabled }: { enabled: boolean }) {
  const id = useId();
  const queryClient = useQueryClient();
  const mutation = useMutation({
    mutationFn: (next: boolean) =>
      setDataforseoAutomaticCalls({ data: { enabled: next } }),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: ["dataforseoUsage"] }),
  });
  const checked = mutation.isPending ? mutation.variables : enabled;
  return (
    <Row
      label="Automatic DataForSEO calls"
      htmlFor={id}
      description={
        <>
          {checked
            ? "On: the dashboard's backlink cards load by themselves once a day, and a rank tracker looks up suggested keywords and checks new keywords as soon as they are added."
            : "Off: those calls wait for a click (a Load button on the dashboard, a question in the rank tracker). Searches, checks and refreshes you start still run."}{" "}
          This applies to every project.
        </>
      }
    >
      <Switch
        id={id}
        checked={checked}
        disabled={mutation.isPending}
        onCheckedChange={(next) => mutation.mutate(next)}
      />
    </Row>
  );
}
