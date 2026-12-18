import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { PlugsIcon } from "@phosphor-icons/react";
import { Panel, SectionMessage, btnClass } from "@/client/components/optic";
import { LoadError } from "@/client/features/settings/optic/layout";
import { useActivity } from "../../growth/activity";
import { ActivityBoard } from "../../growth/ActivityPanels";
import { Briefing } from "@/client/features/growth/Briefing";
import type { FlowRange } from "@/types/schemas/hub-flow";
import { flowOptions } from "../flow/flowQueries";
import { needHref } from "../hubQueries";
import { KpiBoard, type KpiTile } from "../viz/KpiBoard";
import { InboxSummary } from "./InboxSummary";
import { overviewTiles, partialStarts } from "./overviewModel";
import { overviewSeriesOptions } from "./overviewQueries";

const loadingTiles: KpiTile[] = ["visits", "search", "signups", "paying"].map(
  (id) => ({ id, label: "", value: null, state: "loading", spark: [] }),
);

export function HubOverview({
  projectId,
  days,
}: {
  projectId: string;
  days: FlowRange;
}) {
  const flowQuery = useQuery({
    ...flowOptions(projectId, days),
    placeholderData: undefined,
  });
  const series = useQuery(overviewSeriesOptions(projectId, days));
  const { report } = useActivity(projectId);
  const result = flowQuery.data;
  if (flowQuery.isPending || series.isPending) return <HubOverviewSkeleton />;
  if (!result?.ok)
    return (
      <Panel>
        <LoadError
          error={result ? new Error(result.message) : flowQuery.error}
          fallback="The overview could not be loaded."
          onRetry={() => void flowQuery.refetch()}
          retrying={flowQuery.isFetching}
        />
      </Panel>
    );
  const flow = result.value;
  const tiles = overviewTiles(flow, series.data ?? null, (href) =>
    needHref(projectId, href),
  )
    .filter((tile) => !tile.state || tile.state === "ok")
    .filter(
      (tile) =>
        tile.id !== "paying" ||
        !flow.steps.some((s) => s.id === "paying" && s.testData),
    );
  const main = tiles.filter((t) => t.id !== "ai" && t.id !== "indexed");
  const highlights =
    main.length >= 3
      ? main
      : [...main, ...tiles.filter((t) => !main.includes(t))].slice(0, 4);
  const partial = partialStarts(flow);
  if (!highlights.length && report)
    return (
      <>
        <p className="o-growth-note">
          App activity · {report.periodDays} days through{" "}
          {report.generatedAt.slice(0, 10)} UTC
        </p>
        <ActivityBoard data={report} />
        <Briefing overview projectId={projectId} days={days} />
      </>
    );
  if (!highlights.length)
    return (
      <Panel>
        <SectionMessage
          size="page"
          icon={PlugsIcon}
          title="Connect a data source"
          actions={
            <Link
              className={btnClass("primary")}
              to="/p/$projectId/sources"
              params={{ projectId }}
            >
              Data sources
            </Link>
          }
        >
          Start with Search Console for search clicks or PostHog for visits and
          signups. Trends appear after the first sync.
        </SectionMessage>
      </Panel>
    );
  return (
    <>
      <KpiBoard
        tiles={highlights}
        compareText={"vs prior " + days + " days"}
        chartHeight={214}
      >
        <p className="o-ovw-foot">
          Compared with the previous {days} days.{" "}
          {partial.length ? "Partial coverage · " + partial.join(" · ") : null}
          {series.isError ? (
            <button
              className="o-btn o-btn-quiet o-sm"
              onClick={() => void series.refetch()}
            >
              Retry trend
            </button>
          ) : null}
        </p>
      </KpiBoard>
      <Briefing
        overview
        projectId={projectId}
        days={days}
        showSignups={main.some((t) => t.id === "signups")}
      >
        <InboxSummary projectId={projectId} />
      </Briefing>
    </>
  );
}
export function HubOverviewSkeleton() {
  return (
    <>
      <KpiBoard tiles={loadingTiles} compareText="" chartHeight={214}>
        <p className="o-ovw-foot">
          <span className="o-ghost w-52" />
        </p>
      </KpiBoard>
    </>
  );
}
