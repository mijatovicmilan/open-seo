import type { ComponentType, ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { PlugsIcon } from "@phosphor-icons/react";
import {
  btnClass,
  PageFrame,
  PageHead,
  Panel,
  SectionMessage,
} from "@/client/components/optic";
import { LoadError } from "@/client/features/settings/optic/layout";
import { connectorsInArea, type HubArea } from "@/shared/hubConnectors";
import { HubFreshness } from "./HubFreshness";
import { hubSourcesOptions, needHref, type HubSource } from "./hubQueries";

// Seenly growth hub (fork feature, see FORK-CHANGES.md): the frame of every
// hub screen. It shows the screen's Connect state, with the reason, until
// one of its area's connectors is connected, and then hands the connected
// sources to the screen's own content. Screens never render an empty table
// for an unconnected source.

function ConnectState({
  projectId,
  sources,
  icon,
  connectText,
}: {
  projectId: string;
  sources: HubSource[];
  icon: ComponentType<{ "aria-hidden"?: boolean }>;
  connectText?: string;
}) {
  const available = sources.filter((source) => source.available);
  if (available.length === 0) {
    return (
      <Panel>
        <SectionMessage size="page" icon={icon} title="Coming soon">
          {sources.map((source) => source.description).join(" ")}
        </SectionMessage>
      </Panel>
    );
  }
  // The first need of a switched-on source says exactly what is missing.
  const blocked = available.find(
    (source) => source.enabled && source.needs.length > 0,
  );
  const need = blocked?.needs[0];
  const href = need?.href
    ? needHref(projectId, need.href)
    : `/p/${projectId}/settings/integrations#sources`;
  return (
    <Panel>
      <SectionMessage
        size="page"
        icon={icon}
        title={`Connect ${available.map((source) => source.label).join(" or ")}`}
        actions={
          <Link to={href} className={btnClass("primary")}>
            <PlugsIcon aria-hidden />
            {need ? "Fix it" : "Connect"}
          </Link>
        }
      >
        {need
          ? `${blocked?.label}: ${need.message}`
          : (connectText ??
            available.map((source) => source.description).join(" "))}
      </SectionMessage>
    </Panel>
  );
}

export function HubScreen({
  projectId,
  area,
  title,
  description,
  icon,
  connectText,
  freshness,
  actions,
  children,
}: {
  projectId: string;
  area: HubArea;
  title: string;
  description: string;
  icon: ComponentType<{ "aria-hidden"?: boolean }>;
  /** One sentence for the Connect state that names the sources to pick
   *  from, for areas with more than one (instead of their descriptions). */
  connectText?: string;
  /** The line under the title when the screen reads other sources than
   *  its area's connectors (Flow reads every step's). */
  freshness?: ReactNode;
  /** Controls on the title row (the range). */
  actions?: ReactNode;
  /** The screen's content, given only the area's connected sources. */
  children: (connected: HubSource[]) => ReactNode;
}) {
  const query = useQuery(hubSourcesOptions(projectId));
  const ids: readonly string[] = connectorsInArea(area);
  const sources = (query.data?.sources ?? []).filter((source) =>
    ids.includes(source.id),
  );
  const connected = sources.filter((source) => source.connected);

  return (
    <PageFrame
      head={
        <PageHead
          title={title}
          description={
            freshness ??
            // While sources load, a one-line ghost holds the freshness
            // line's place, so the head does not change height.
            (query.isPending ? (
              <span
                className="o-ghost inline-block"
                style={{ width: 220, height: 12 }}
                aria-hidden
              />
            ) : connected.length > 0 ? (
              <HubFreshness sources={connected} />
            ) : (
              description
            ))
          }
          actions={actions}
        />
      }
    >
      {query.isError && !query.data ? (
        <Panel>
          <LoadError
            error={query.error}
            fallback="Sources could not be loaded."
            onRetry={() => void query.refetch()}
            retrying={query.isFetching}
          />
        </Panel>
      ) : !query.data ? (
        <Panel>
          <div className="o-msg o-msg-page" role="status" aria-label="Loading">
            <span className="o-ic">
              <span className="o-ghost" style={{ width: 16, height: 16 }} />
            </span>
            <h3>
              <span className="o-ghost" style={{ width: 200 }} />
            </h3>
            <p>
              <span className="o-ghost" style={{ width: 320 }} />
            </p>
          </div>
        </Panel>
      ) : connected.length === 0 ? (
        <ConnectState
          projectId={projectId}
          sources={sources}
          icon={icon}
          connectText={connectText}
        />
      ) : (
        children(connected)
      )}
    </PageFrame>
  );
}
