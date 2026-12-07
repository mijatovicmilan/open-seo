import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { Panel, Seg } from "@/client/components/optic";
import { Note } from "@/client/features/settings/optic/layout";
import { getStandardErrorMessage } from "@/client/lib/error-messages";
import { getAnalyticsSource } from "@/serverFunctions/analyticsSource";
import { ConnectPosthog } from "./PosthogConnect";
import { ConnectedPosthog } from "./PosthogConnected";
import type { SourceView } from "./posthogUi";

// Fork addition (FORK-CHANGES.md): choose the project's analytics source,
// Google Analytics or PostHog. The GA4 card (children) shows for GA4.

type Provider = "ga4" | "posthog";

const PROVIDERS: ReadonlyArray<readonly [Provider, string]> = [
  ["ga4", "Google Analytics"],
  ["posthog", "PostHog"],
];

const analyticsSourceQueryKey = (projectId: string) => [
  "analyticsSource",
  projectId,
];

function useAnalyticsSource(projectId: string) {
  return useQuery({
    queryKey: analyticsSourceQueryKey(projectId),
    queryFn: () => getAnalyticsSource({ data: { projectId } }),
    staleTime: 60_000,
  });
}

export function AnalyticsSourceSection({
  projectId,
  children,
}: {
  projectId: string;
  children: React.ReactNode;
}) {
  const sourceQuery = useAnalyticsSource(projectId);
  const source = sourceQuery.data;
  const [view, setView] = React.useState<Provider | null>(null);
  const shown: Provider = view ?? source?.provider ?? "ga4";

  const labelId = React.useId();

  return (
    <div className="flex flex-col gap-3">
      {/* The cards below name their integration, so this row only labels the
          source switch and carries no section heading. */}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <span id={labelId} className="text-(--o-ink-2)">
          Analytics source
        </span>
        <Seg
          label="Analytics source"
          size="sm"
          value={shown}
          onChange={setView}
          options={PROVIDERS.map(([value, label]) => ({
            value,
            label: (
              <>
                {label}
                {source?.provider === value ? (
                  <span className="o-badge ml-1.5">in use</span>
                ) : null}
              </>
            ),
          }))}
        />
      </div>
      {sourceQuery.isError ? (
        <Note tone="bad">{getStandardErrorMessage(sourceQuery.error)}</Note>
      ) : null}
      {shown === "ga4" ? (
        <>
          {source?.provider === "posthog" ? (
            <Note>
              This project reads its analytics from PostHog. Disconnect PostHog
              to use Google Analytics again.
            </Note>
          ) : null}
          {children}
        </>
      ) : source ? (
        <PosthogCard projectId={projectId} source={source} />
      ) : (
        <Panel className="o-ws-gcard">
          <div
            role="status"
            aria-label="Loading analytics source"
            className="o-ws-gcard-wait p-(--o-pad)"
          >
            <span className="o-ghost" style={{ width: "62%" }} />
            <span className="o-ghost" style={{ width: 120, height: 28 }} />
          </div>
        </Panel>
      )}
    </div>
  );
}

function PosthogCard({
  projectId,
  source,
}: {
  projectId: string;
  source: SourceView;
}) {
  const titleId = React.useId();
  const connected =
    source.provider === "posthog" && Boolean(source.posthogProjectId);
  return (
    <Panel className="o-ws-gcard" labelledBy={titleId}>
      <header className="o-ws-gcard-head">
        <h2 className="o-panel-title" id={titleId}>
          PostHog
        </h2>
        <span
          className="o-ws-status"
          data-tone={connected ? (source.key ? "ok" : "warn") : undefined}
        >
          {connected
            ? source.key
              ? "Connected"
              : "Setup required"
            : "Not connected"}
        </span>
      </header>
      <div className="o-ws-gcard-body">
        {connected ? (
          <ConnectedPosthog projectId={projectId} source={source} />
        ) : (
          <ConnectPosthog projectId={projectId} source={source} />
        )}
        {!source.canManage ? (
          <p className="o-ws-gcard-hint">
            Ask an organization owner or admin to change this project&rsquo;s
            analytics source.
          </p>
        ) : null}
        <p className="text-xs leading-4 text-(--o-ink-3)">
          Read with a read-only personal API key (scope Query: read) over
          PostHog's query API; the key is stored encrypted and shown only as its
          first and last characters. Page views and events are exact; on sites
          that count visitors without cookies, users and sessions are estimates.
          PostHog has no ecommerce data.
        </p>
      </div>
    </Panel>
  );
}
