import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { CaretRightIcon } from "@phosphor-icons/react";
import { Panel, PanelHead, fmtInt } from "@/client/components/optic";
import { Ghost } from "../dashboard/parts";
import { hubSourcesOptions } from "../hub/hubQueries";
import { trafficOverviewOptions } from "../hub/traffic/trafficQueries";
import { LoadError } from "../settings/optic/layout";

export function WebsiteActivity({
  projectId,
  children,
}: {
  projectId: string;
  children: React.ReactNode;
}) {
  const hub = useQuery(hubSourcesOptions(projectId));
  const ready = hub.data?.sources.some(
    (s) => s.id === "posthog_traffic" && s.connected && s.lastSuccessAt,
  );
  const query = useQuery({
    ...trafficOverviewOptions(projectId, 28),
    enabled: !!ready,
    placeholderData: undefined,
  });
  if (hub.isPending) return null;
  if (!ready)
    return (
      children ?? (
        <Panel>
          <p className="o-growth-body">
            Connect PostHog in{" "}
            <Link
              className="o-growth-link"
              to="/p/$projectId/sources"
              params={{ projectId }}
            >
              Data sources
            </Link>{" "}
            to measure website activity.
          </p>
        </Panel>
      )
    );
  const overview = query.data;
  if (query.isError)
    return (
      <Panel>
        <LoadError
          error={query.error}
          fallback="Couldn’t load website activity."
          onRetry={() => void query.refetch()}
          retrying={query.isFetching}
        />
      </Panel>
    );
  if (!overview)
    return (
      <Panel>
        <div className="o-growth-body">
          <Ghost width="100%" height={148} />
        </div>
      </Panel>
    );
  const attribution = overview.signups;
  const pages = overview.pages.slice(0, 8);
  const placements = overview.placements.slice(0, 8);
  const showCredit = attribution.clicks > 0;
  return (
    <>
      <Panel>
        <PanelHead
          title="Website activity · 28 days"
          actions={
            <Link
              className="o-growth-link"
              to="/p/$projectId/traffic"
              params={{ projectId }}
              search={{ days: 28 }}
            >
              All visits
              <CaretRightIcon aria-hidden />
            </Link>
          }
        />
        {pages.length ? (
          <div className="o-growth-table">
            <table>
              <thead>
                <tr>
                  <th>Page</th>
                  <th>Visits</th>
                  {showCredit ? (
                    <>
                      <th>Clicks</th>
                      <th>Signups</th>
                    </>
                  ) : null}
                </tr>
              </thead>
              <tbody>
                {pages.map((page) => {
                  const credit = attribution.byPage.last.find(
                    (row) => row.key === page.path,
                  );
                  return (
                    <tr key={page.path}>
                      <th>
                        <Link
                          className="o-growth-channel"
                          to="/p/$projectId/discovery"
                          params={{ projectId }}
                          search={{ page: page.path, days: 28 }}
                        >
                          {page.path}
                        </Link>
                      </th>
                      <td>{fmtInt(page.sessions)}</td>
                      {showCredit ? (
                        <>
                          <td>{fmtInt(credit?.clicks ?? 0)}</td>
                          <td>{fmtInt(credit?.signups ?? 0)}</td>
                        </>
                      ) : null}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="o-growth-body">No page visits in this period.</p>
        )}
        {placements.length ? (
          <div className="o-growth-table">
            <table>
              <thead>
                <tr>
                  <th>Button placement</th>
                  <th>Clicks</th>
                </tr>
              </thead>
              <tbody>
                {placements.map((row) => (
                  <tr key={row.placement}>
                    <th>{row.placement}</th>
                    <td>{fmtInt(row.clicks)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
        <p className="o-growth-note">
          {showCredit
            ? "A signup is credited to the page where the visitor clicked a matching link within the preceding seven days."
            : "No link clicks with attribution data in this period."}
        </p>
      </Panel>
      <Link
        className="o-btn o-btn-secondary o-sm w-fit"
        to="/p/$projectId/flow"
        params={{ projectId }}
      >
        Build a website funnel
      </Link>
      {children}
    </>
  );
}
