import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ArrowClockwiseIcon } from "@phosphor-icons/react";
import { Btn, ConfirmAction } from "@/client/components/optic";
import {
  GhostRows,
  LoadError,
  Row,
  Section,
} from "@/client/features/settings/optic/layout";
import { disconnectHubConnector } from "@/serverFunctions/hub";
import { HubConnectDialog } from "./HubConnectDialog";
import { freshnessText } from "./HubFreshness";
import {
  hubSourcesOptions,
  hubSourcesQueryKey,
  needHref,
  sourceStatus,
  useHashTarget,
  useRefreshSource,
  type HubSource,
} from "./hubQueries";
import { SANDBOX_LABEL, SANDBOX_TITLE, sourceAnchor } from "./hubStatus";

// Seenly growth hub (fork feature, see FORK-CHANGES.md): every connector
// on the Integrations page, with its status, freshness, what it still
// needs, and Connect, Disconnect and Refresh now.

function StatusLine({
  projectId,
  source,
}: {
  projectId: string;
  source: HubSource;
}) {
  if (!source.available) return <>{source.description}</>;
  if (!source.enabled) return <>{source.description}</>;
  const [need] = source.needs;
  if (need) {
    return need.href ? (
      <>
        {need.message}{" "}
        <Link
          to={needHref(projectId, need.href)}
          className="text-(--o-accent-text) hover:underline"
        >
          Fix
        </Link>
      </>
    ) : (
      <>{need.message}</>
    );
  }
  const fresh = freshnessText(source);
  if (source.lastRun?.status === "error") {
    return (
      <>
        Last run failed: {source.lastRun.message ?? "unknown error"}
        {source.lastSuccessAt ? ` · ${fresh}` : ""}
      </>
    );
  }
  return (
    <>
      {fresh}
      {source.lastRun?.status === "ok" && source.lastRun.message
        ? ` · last run: ${source.lastRun.message}`
        : ""}
      {source.key
        ? ` · key …${source.key.hint}${source.key.kind === "env" ? " (.env)" : ""}`
        : ""}
    </>
  );
}

function SourceRow({
  projectId,
  source,
  canManage,
  onConnect,
}: {
  projectId: string;
  source: HubSource;
  canManage: boolean;
  onConnect: () => void;
}) {
  const queryClient = useQueryClient();
  const [confirming, setConfirming] = React.useState(false);
  const status = sourceStatus(source);
  const invalidate = () =>
    queryClient.invalidateQueries({ queryKey: hubSourcesQueryKey(projectId) });

  const refresh = useRefreshSource(projectId, source);
  const disconnect = useMutation({
    mutationFn: () =>
      disconnectHubConnector({ data: { projectId, connector: source.id } }),
    onSettled: () => {
      setConfirming(false);
      void invalidate();
    },
  });

  return (
    <Row
      label={
        <span className="inline-flex items-center gap-2">
          {source.label}
          <span className="o-ws-status" data-tone={status.tone}>
            {status.label}
          </span>
          {source.enabled && source.testData ? (
            <span
              className="o-ws-status"
              data-tone="warn"
              title={SANDBOX_TITLE}
            >
              {SANDBOX_LABEL}
            </span>
          ) : null}
        </span>
      }
      description={<StatusLine projectId={projectId} source={source} />}
    >
      {source.available ? (
        <div className="flex flex-wrap items-center justify-end gap-2">
          {source.enabled &&
          source.needs.length === 0 &&
          source.cadence !== "On upload" ? (
            <Btn
              size="sm"
              variant="quiet"
              pending={refresh.isPending}
              icon={<ArrowClockwiseIcon aria-hidden />}
              onClick={() => refresh.mutate()}
            >
              Refresh now
            </Btn>
          ) : null}
          {canManage ? (
            <Btn size="sm" onClick={onConnect}>
              {source.enabled ? "Settings" : "Connect"}
            </Btn>
          ) : null}
          {canManage && source.enabled ? (
            <Btn size="sm" variant="danger" onClick={() => setConfirming(true)}>
              Disconnect
            </Btn>
          ) : null}
        </div>
      ) : null}
      {confirming ? (
        <ConfirmAction
          title={`Disconnect ${source.label}?`}
          confirmLabel="Disconnect"
          pending={disconnect.isPending}
          onConfirm={() => disconnect.mutate()}
          onClose={() => setConfirming(false)}
        >
          It stops syncing. Data already stored stays, and the key stays saved
          for the organization.
        </ConfirmAction>
      ) : null}
    </Row>
  );
}

export function SourcesSection({ projectId }: { projectId: string }) {
  const query = useQuery(hubSourcesOptions(projectId));
  const [connecting, setConnecting] = React.useState<HubSource | null>(null);
  const sources = query.data?.sources ?? [];
  const target = useHashTarget(sourceAnchor(""), Boolean(query.data));

  return (
    <Section
      id="sources"
      title="Sources"
      description="Seenly's connectors. Each one is optional: connect the ones this project uses, and its screen fills in."
    >
      {query.isError && !query.data ? (
        <LoadError
          error={query.error}
          fallback="Sources could not be loaded."
          onRetry={() => void query.refetch()}
          retrying={query.isFetching}
        />
      ) : !query.data ? (
        <GhostRows rows={6} />
      ) : (
        sources.map((source) => (
          <div
            key={source.id}
            id={sourceAnchor(source.id)}
            className="o-hub-src-row"
            data-target={target === sourceAnchor(source.id) ? "" : undefined}
          >
            <SourceRow
              projectId={projectId}
              source={source}
              canManage={query.data.canManage}
              onConnect={() => setConnecting(source)}
            />
          </div>
        ))
      )}
      {connecting ? (
        <HubConnectDialog
          projectId={projectId}
          source={connecting}
          onClose={() => setConnecting(null)}
        />
      ) : null}
    </Section>
  );
}
