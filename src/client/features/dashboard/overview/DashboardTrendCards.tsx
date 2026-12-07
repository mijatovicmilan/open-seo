import type { ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { RobotIcon, TrendUpIcon } from "@phosphor-icons/react";
import { sort } from "remeda";
import { cn } from "cn";
import { DashPanel, Ghost, PanelLink } from "@/client/features/dashboard/parts";
import { getAiVisibilityTrend } from "@/serverFunctions/ai-visibility";
import {
  getLatestRankResults,
  getRankConfigTrend,
  getRankTrackingConfigSummaries,
} from "@/serverFunctions/rank-tracking";
import type { RankTrackingRow } from "@/types/schemas/rank-tracking";

// Fork feature (FORK-CHANGES.md): small trend cards on the dashboard, read
// from what rank tracking and AI visibility already stored. Nothing here
// calls DataForSEO.

/** The project's rank tracker with the newest check and its keyword rows. */
export function useDashboardRank(projectId: string) {
  const summaries = useQuery({
    queryKey: ["rankConfigSummaries", projectId],
    queryFn: () => getRankTrackingConfigSummaries({ data: { projectId } }),
  });
  // The tracker checked most recently; most projects have one.
  const config = (summaries.data ?? [])
    .filter((item) => item.keywordCount > 0)
    .reduce<
      NonNullable<typeof summaries.data>[number] | null
    >((best, item) => (!best || (item.lastRunCompletedAt ?? "") > (best.lastRunCompletedAt ?? "") ? item : best), null);
  const results = useQuery({
    queryKey: ["dashboardRankResults", projectId, config?.id],
    queryFn: () =>
      getLatestRankResults({
        data: { projectId, configId: config!.id, comparePeriod: "7d" },
      }),
    enabled: Boolean(config),
  });
  const rows = results.data?.rows ?? [];
  const device: "desktop" | "mobile" = rows.some(
    (row) => row.desktop.checkedAt !== null,
  )
    ? "desktop"
    : "mobile";
  return {
    loading: summaries.isPending || (Boolean(config) && results.isPending),
    config,
    device,
    rows,
  };
}

export type DashboardRank = ReturnType<typeof useDashboardRank>;

/** Keywords that fell since the check a week ago, biggest fall first. */
export function rankDrops(rank: DashboardRank) {
  const drops = rank.rows
    .map((row) => ({ row, result: row[rank.device] }))
    .filter(
      ({ result }) =>
        result.previousPosition !== null &&
        (result.position === null || result.position > result.previousPosition),
    )
    .map(({ row, result }) => ({
      keyword: row.keyword,
      from: result.previousPosition!,
      to: result.position,
      fall: (result.position ?? 101) - result.previousPosition!,
    }));
  return sort(drops, (a, b) => b.fall - a.fall);
}

function rankSummary(rows: RankTrackingRow[], device: "desktop" | "mobile") {
  const checked = rows.filter((row) => row[device].checkedAt !== null);
  const ranked = checked
    .map((row) => row[device].position)
    .filter((position): position is number => position !== null);
  let up = 0;
  let down = 0;
  for (const row of checked) {
    const { position, previousPosition } = row[device];
    if (previousPosition === null || position === previousPosition) continue;
    if (position !== null && position < previousPosition) up++;
    else down++;
  }
  return {
    checked: checked.length,
    top10: ranked.filter((position) => position <= 10).length,
    average:
      ranked.length > 0
        ? ranked.reduce((sum, position) => sum + position, 0) / ranked.length
        : null,
    up,
    down,
  };
}

export function DashboardTrendCards({
  projectId,
  rank,
}: {
  projectId: string;
  rank: DashboardRank;
}) {
  return (
    <div className="o-dash-grid">
      <RankCard projectId={projectId} rank={rank} />
      <AiCard projectId={projectId} />
    </div>
  );
}

const rankIcon = <TrendUpIcon className="o-dash-src-ic" aria-hidden />;
const aiIcon = <RobotIcon className="o-dash-src-ic" aria-hidden />;

/** One number with its note, and its trend as a sparkline on the right. */
function TrendCard({
  id,
  title,
  icon,
  action,
  label,
  value,
  note,
  points,
  color,
}: {
  id: string;
  title: string;
  icon: ReactNode;
  action: ReactNode;
  label: string;
  value: ReactNode;
  note: ReactNode;
  points: number[];
  color: string;
}) {
  return (
    <DashPanel id={id} title={title} icon={icon} action={action}>
      <div className="o-dash-body flex-row! items-end justify-between gap-4">
        <dl className="o-dash-stats">
          <div className="o-stat">
            <dt>{label}</dt>
            <dd className="o-v">{value}</dd>
            <dd className="o-d text-xs text-(--o-ink-2)">{note}</dd>
          </div>
        </dl>
        <Sparkline points={points} color={color} />
      </div>
    </DashPanel>
  );
}

/** The panel's shape while its numbers load. */
function TrendGhost({
  id,
  title,
  icon,
}: {
  id: string;
  title: string;
  icon: ReactNode;
}) {
  return (
    <DashPanel id={id} title={title} icon={icon}>
      <div className="o-dash-body" aria-busy>
        <div className="o-stat">
          <Ghost width={120} height={6} />
          <Ghost width={64} height={14} className="o-dash-ghost-v" />
        </div>
      </div>
    </DashPanel>
  );
}

/** A line with no axes; nothing with fewer than two points. */
function Sparkline({ points, color }: { points: number[]; color: string }) {
  if (points.length < 2) return null;
  const min = Math.min(...points);
  const max = Math.max(...points);
  const span = max - min || 1;
  const path = points
    .map((point, index) => {
      const x = (index / (points.length - 1)) * 96 + 2;
      const y = 30 - ((point - min) / span) * 26;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");
  return (
    <svg
      viewBox="0 0 100 32"
      className="mb-1 h-10 w-32 shrink-0 overflow-visible"
      aria-hidden
    >
      <polyline
        points={path}
        fill="none"
        stroke={color}
        strokeWidth={2}
        strokeLinejoin="round"
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}

function RankCard({
  projectId,
  rank,
}: {
  projectId: string;
  rank: DashboardRank;
}) {
  const { config, device, rows } = rank;
  const trend = useQuery({
    queryKey: ["rankConfigTrend", projectId, config?.id, device, 90],
    queryFn: () =>
      getRankConfigTrend({
        data: { projectId, configId: config!.id, device, sinceDays: 90 },
      }),
    enabled: Boolean(config),
  });
  const title = "Rank tracking";
  if (rank.loading)
    return <TrendGhost id="rank-trend" title={title} icon={rankIcon} />;
  if (!config) {
    return (
      <EmptyCard
        id="rank-trend"
        title={title}
        icon={rankIcon}
        text="No keywords tracked yet."
        action={
          <PanelLink to="/p/$projectId/rank-tracking" params={{ projectId }}>
            Track keywords
          </PanelLink>
        }
      />
    );
  }
  const summary = rankSummary(rows, device);
  return (
    <TrendCard
      id="rank-trend"
      title={title}
      icon={rankIcon}
      action={
        <PanelLink
          to="/p/$projectId/rank-tracking/$configId"
          params={{ projectId, configId: config.id }}
        >
          Open tracker
        </PanelLink>
      }
      label={`Tracked keywords in the top 10 (${device})`}
      value={
        <>
          {summary.top10}
          <span className="text-[15px] font-normal text-(--o-ink-2)">
            {" "}
            of {summary.checked}
          </span>
        </>
      }
      note={
        <>
          {summary.average !== null
            ? `Average position ${summary.average.toFixed(1)}`
            : "None in the top 100"}
          {summary.up + summary.down > 0 ? (
            <>
              {" · "}
              <span className="text-(--o-good)">{summary.up} up</span>
              {", "}
              <span className={cn(summary.down > 0 && "text-(--o-bad)")}>
                {summary.down} down
              </span>{" "}
              in 7 days
            </>
          ) : null}
        </>
      }
      points={(trend.data ?? []).map((run) => run.top3 + run.top4to10)}
      color="var(--chart-1)"
    />
  );
}

function AiCard({ projectId }: { projectId: string }) {
  const trend = useQuery({
    queryKey: ["aiVisibilityTrend", projectId, 28],
    queryFn: () => getAiVisibilityTrend({ data: { projectId, days: 28 } }),
    retry: false,
  });
  const title = "AI visibility";
  if (trend.isPending)
    return <TrendGhost id="ai-trend" title={title} icon={aiIcon} />;
  const data = trend.data;
  const link = (
    <PanelLink to="/p/$projectId/ai-visibility" params={{ projectId }}>
      Prompt tracking
    </PanelLink>
  );
  if (!data || data.comparison === "no_data" || data.mentions.current === null)
    return (
      <EmptyCard
        id="ai-trend"
        title={title}
        icon={aiIcon}
        text="No prompts tracked yet. Track prompts to see how often AI answers name you."
        action={link}
      />
    );
  const change = data.mentions.change;
  return (
    <TrendCard
      id="ai-trend"
      title={title}
      icon={aiIcon}
      action={link}
      label="AI answers that name you"
      // Rates come as percents.
      value={`${Math.round(data.mentions.current)}%`}
      note={
        <>
          Tracked prompts, last 28 days
          {change !== null ? (
            <span
              className={cn(
                "ml-1",
                change > 0 && "text-(--o-good)",
                change < 0 && "text-(--o-bad)",
              )}
            >
              {change > 0 ? "+" : ""}
              {change.toFixed(1)} pts
            </span>
          ) : null}
        </>
      }
      points={data.runs
        .map((run) => run.mentionRate)
        .filter((rate): rate is number => rate !== null)}
      color="var(--chart-5)"
    />
  );
}

function EmptyCard({
  id,
  title,
  icon,
  text,
  action,
}: {
  id: string;
  title: string;
  icon: ReactNode;
  text: string;
  action: ReactNode;
}) {
  return (
    <DashPanel id={id} title={title} icon={icon} action={action}>
      <div className="o-dash-body">
        <p className="o-dash-quiet mt-0!">{text}</p>
      </div>
    </DashPanel>
  );
}
