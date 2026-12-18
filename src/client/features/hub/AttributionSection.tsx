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

type Status = Awaited<ReturnType<typeof getAttributionStatus>>;

function Counts({ status }: { status: Status }) {
  const { signups, clicks, matched, noClickId, unmatched, keyEvents } = status;
  return (
    <>
      <Row
        label="Signups received"
        description={
          signups ? (
            <>
              <strong>{fmtInt(signups)}</strong>{" "}
              {signups === 1 ? "account" : "accounts"} recorded by PostHog,
              including signups without a website click.
            </>
          ) : (
            "No signups recorded in this period."
          )
        }
      />
      <Row
        label="Website clicks with a tracking ID"
        description={
          <>
            <strong>{fmtInt(clicks)}</strong>{" "}
            {clicks === 1 ? "click" : "clicks"} with a <code>click_id</code>.
            {clicks === 0 && keyEvents.length > 0 ? (
              <>
                {" "}
                Events such as <code>{keyEvents[0]}</code> can still be counted
                without an ID.
              </>
            ) : null}
          </>
        }
      />
      <Row
        label="Signups linked to a website click"
        description={
          signups ? (
            <>
              <strong>
                {fmtInt(matched)} of {fmtInt(signups)}
              </strong>{" "}
              matched a click with the same ID in the previous 7 days.
              {noClickId > 0 ? (
                <p>
                  {fmtInt(noClickId)} had no tracking ID. This can happen with
                  direct or app store signups.
                </p>
              ) : null}
              {unmatched > 0 ? (
                <p>
                  {fmtInt(unmatched)} had an ID but no matching click in the
                  7-day window.
                </p>
              ) : null}
            </>
          ) : (
            "Waiting for the first signup in this period."
          )
        }
      />
    </>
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
        ? `PostHog last synced ${formatRelativeTime(source.lastSuccessAt)}.`
        : "Counts will appear after the first PostHog sync."}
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
      description={
        query.data
          ? `Last ${query.data.days} days. A matching click links a signup to its landing page and channel.`
          : "Which website visits led to signups?"
      }
    >
      {sources.isError && !sources.data ? (
        <LoadError
          error={sources.error}
          fallback="PostHog status could not be loaded."
          onRetry={() => void sources.refetch()}
          retrying={sources.isFetching}
        />
      ) : query.isError && !query.data ? (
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
          {posthog?.enabled && posthog.lastSuccessAt ? (
            <Counts status={query.data} />
          ) : null}
        </>
      )}
    </Section>
  );
}
