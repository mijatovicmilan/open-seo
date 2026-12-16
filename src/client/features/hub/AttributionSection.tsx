import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { fmtInt } from "@/client/components/optic";
import {
  GhostRows,
  LoadError,
  Note,
  Row,
  Section,
} from "@/client/features/settings/optic/layout";
import { formatRelativeTime } from "@/client/lib/relative-time";
import { getAttributionStatus } from "@/serverFunctions/hub-traffic";
import {
  hubSourcesOptions,
  needHref,
  useHashTarget,
  type HubSource,
} from "./hubQueries";
import { sourceAnchor } from "./hubStatus";

// Seenly growth hub (fork feature, see FORK-CHANGES.md): the Attribution
// card in Settings → Integrations. The click_id standard in plain words,
// with what PostHog has delivered for this project: site clicks that carry
// a click_id, and account_created events from the app with the same id.
// Every "send click_id" and "send account_created" fix links here.

type Status = Awaited<ReturnType<typeof getAttributionStatus>>;

function Chip({ ok, children }: { ok: boolean; children: string }) {
  return (
    <span className="o-ws-status" data-tone={ok ? "ok" : "warn"}>
      {children}
    </span>
  );
}

const seen = (lastAt: string | null) =>
  lastAt ? ` · last seen ${formatRelativeTime(lastAt)}` : "";

function ClicksRow({ status }: { status: Status }) {
  const { count, lastAt } = status.clicks;
  const events = status.keyEvents;
  return (
    <Row
      label={
        <span className="inline-flex flex-wrap items-center gap-2">
          1. Site clicks carry a click_id
          <Chip ok={lastAt !== null}>
            {lastAt ? "Arriving" : "Not seen yet"}
          </Chip>
        </span>
      }
      description={
        <>
          When a visitor clicks a sign-up button, the site sends an event with a{" "}
          <code>click_id</code> property: a new random id per click, with where
          the button sits. Any event name works.
          <br />
          <span className="text-(--o-ink)">
            {lastAt
              ? `${fmtInt(count)} ${count === 1 ? "click" : "clicks"} with a click_id in the last ${status.days} days${seen(lastAt)}.`
              : events.length > 0
                ? `None seen yet. Until one arrives, Flow and the dashboard count the PostHog key events (${events.join(", ")}) instead, marked as a fallback.`
                : "None seen yet, and no PostHog key events are picked to stand in."}
          </span>
        </>
      }
    />
  );
}

function SignupsRow({ status }: { status: Status }) {
  const { withClickId, withoutClickId, lastAt } = status.signups;
  const without =
    withoutClickId > 0 ? `, ${fmtInt(withoutClickId)} without one` : "";
  return (
    <Row
      label={
        <span className="inline-flex flex-wrap items-center gap-2">
          2. The app sends account_created
          <Chip ok={lastAt !== null}>
            {lastAt ? "Arriving" : "Not seen yet"}
          </Chip>
        </span>
      }
      description={
        <>
          When the account is created, the app or its API sends{" "}
          <code>account_created</code> with the same <code>click_id</code>. Its{" "}
          <code>distinct_id</code> is the project's pseudonymous analytics
          subject id: never a user id, a name or an email.
          <br />
          <span className="text-(--o-ink)">
            {lastAt
              ? `${fmtInt(withClickId)} ${withClickId === 1 ? "account" : "accounts"} with a click_id in the last ${status.days} days${without}${seen(lastAt)}.`
              : withoutClickId > 0
                ? `${fmtInt(withoutClickId)} ${withoutClickId === 1 ? "account" : "accounts"} in the last ${status.days} days, none with a click_id yet: they count as Unknown.`
                : "No account_created event yet."}
          </span>
        </>
      }
    />
  );
}

function RulesRow() {
  return (
    <Row
      label="3. How signups are counted"
      description={
        <ul className="m-0 list-disc space-y-1 pl-4">
          <li>Only the first account per click_id counts.</li>
          <li>
            An account is credited to its click (its page and channel) when the
            click came at most 7 days before. Otherwise, or without a click_id,
            it counts once as Unknown.
          </li>
          <li>Internal and test accounts are not sent.</li>
        </ul>
      }
    />
  );
}

function SourceNote({
  projectId,
  source,
}: {
  projectId: string;
  source: HubSource | undefined;
}) {
  const href = needHref(
    projectId,
    `#${sourceAnchor(source?.id ?? "posthog_traffic")}`,
  );
  if (!source?.enabled) {
    return (
      <Note
        action={
          <Link to={href} className="o-btn o-btn-quiet o-sm">
            Connect
          </Link>
        }
      >
        Attribution reads the events PostHog stores for this project. Connect
        PostHog traffic in Sources to see what arrives.
      </Note>
    );
  }
  return (
    <Note>
      {source.lastSuccessAt
        ? `As of PostHog traffic's last sync, ${formatRelativeTime(source.lastSuccessAt)}.`
        : "PostHog traffic has not synced yet: the counts fill in after its first run."}
    </Note>
  );
}

export function AttributionSection({ projectId }: { projectId: string }) {
  const query = useQuery({
    queryKey: ["hubAttribution", projectId],
    queryFn: () => getAttributionStatus({ data: { projectId } }),
    staleTime: 60_000,
  });
  const sources = useQuery(hubSourcesOptions(projectId));
  const posthog = sources.data?.sources.find(
    (source) => source.id === "posthog_traffic",
  );
  useHashTarget("attribution", Boolean(query.data && sources.data));

  return (
    <Section
      id="attribution"
      title="Attribution"
      description="How Seenly ties a signup to the page and the channel that brought the visitor: the site marks each sign-up click with a click_id, and the app sends the same click_id when the account is created."
    >
      {query.isError && !query.data ? (
        <LoadError
          error={query.error}
          fallback="Attribution could not be loaded."
          onRetry={() => void query.refetch()}
          retrying={query.isFetching}
        />
      ) : !query.data || !sources.data ? (
        <GhostRows rows={3} />
      ) : (
        <>
          <SourceNote projectId={projectId} source={posthog} />
          <ClicksRow status={query.data} />
          <SignupsRow status={query.data} />
          <RulesRow />
        </>
      )}
    </Section>
  );
}
