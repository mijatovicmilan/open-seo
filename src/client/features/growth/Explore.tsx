import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { MagnifyingGlassIcon, CaretRightIcon } from "@phosphor-icons/react";
import {
  PageFrame,
  PageHead,
  Panel,
  PanelHead,
  SectionMessage,
} from "@/client/components/optic";
import { getProjectTools } from "@/client/navigation/items";
import { OverviewBreakdowns } from "../hub/overview/OverviewBreakdowns";
import { hubBreakdownsOptions } from "../hub/breakdownsQueries";
import { hubSourcesOptions } from "../hub/hubQueries";
import { trafficOverviewOptions } from "../hub/traffic/trafficQueries";
import { useQuery } from "@tanstack/react-query";

export function ToolGroups({
  projectId,
  query = "",
  seo = false,
}: {
  projectId: string;
  query?: string;
  seo?: boolean;
}) {
  const groups = getProjectTools(projectId)
    .filter((_, i) => !seo || i < 3)
    .map((group) => ({
      ...group,
      items: group.items.filter((item) =>
        (group.label + " " + item.label)
          .toLowerCase()
          .includes(query.trim().toLowerCase()),
      ),
    }))
    .filter((group) => group.items.length);
  return groups.length ? (
    <div className="o-tool-groups">
      {groups.map((group) => (
        <Panel key={group.label}>
          <PanelHead title={group.label} />
          {group.items.map(({ to, label, icon: Icon, params }) => (
            <Link to={to} params={params} key={to} className="o-tool-link">
              <Icon aria-hidden />
              {label}
              <CaretRightIcon aria-hidden />
            </Link>
          ))}
        </Panel>
      ))}
    </div>
  ) : (
    <Panel>
      <SectionMessage title="No matching tools" icon={MagnifyingGlassIcon}>
        Try a tool name like keywords, stores or audit.
      </SectionMessage>
    </Panel>
  );
}

export function Explore({ projectId }: { projectId: string }) {
  const [query, setQuery] = useState("");
  const connected = useQuery(hubSourcesOptions(projectId)).data?.sources.some(
    (s) => s.id === "posthog_traffic" && s.connected,
  );
  const traffic = useQuery({
    ...trafficOverviewOptions(projectId, 28),
    enabled: !!connected,
  });
  const details = useQuery({
    ...hubBreakdownsOptions(projectId, 28),
    enabled: !!connected,
  });
  return (
    <PageFrame
      head={
        <PageHead
          title="Explore"
          description="Research a market, open a saved report or investigate a site."
        />
      }
    >
      <label className="o-growth-filter">
        <MagnifyingGlassIcon aria-hidden />
        <input
          type="search"
          aria-label="Filter tools"
          placeholder="Find a tool"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </label>
      <ToolGroups projectId={projectId} query={query} />
      {!query && connected && traffic.data ? (
        <>
          <h2 className="o-panel-title">Website audience · Last 28 days</h2>
          <OverviewBreakdowns
            projectId={projectId}
            traffic={traffic.data}
            breakdowns={details.data ?? null}
            hideEmpty
          />
        </>
      ) : null}
    </PageFrame>
  );
}
