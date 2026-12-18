/* eslint-disable max-lines -- the outreach screen and its tabs (fork feature) */
import { useMemo, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowClockwiseIcon,
  ChecksIcon,
  LinkIcon,
  MagnifyingGlassIcon,
  MagnifyingGlassMinusIcon,
  SlidersHorizontalIcon,
  UsersThreeIcon,
  WarningIcon,
  ChatsIcon,
} from "@phosphor-icons/react";
import {
  Btn,
  DataGrid,
  PageFrame,
  PageHead,
  Panel,
  PanelHead,
  SectionMessage,
  Seg,
  Spinner,
  type GridColumn,
  type GridSort,
} from "@/client/components/optic";
import { LinkTrafficInline } from "@/client/features/posthog/LinkTraffic";
import { Note } from "@/client/features/settings/optic/layout";
import {
  ScheduledTab,
  ScheduleStrip,
  useOutreachSchedule,
} from "@/client/features/outreach/OutreachSchedule";
import { OutreachAnalytics } from "@/client/features/outreach/OutreachAnalytics";
import { OutreachProspectPanel } from "@/client/features/outreach/OutreachProspectPanel";
import { OutreachSettingsForm } from "@/client/features/outreach/OutreachSettingsForm";
import {
  ActionPill,
  AnglePill,
  angleChips,
  angleKeyOf,
  ChipGroup,
  Dot,
  Favicon,
  formatDateTime,
  formatNumber,
  outreachFaviconsKey,
  outreachQueryKey,
  ProspectName,
  type RailChip,
  RowList,
  ScorePill,
  StatusBadge,
  Tag,
  toggleValue,
} from "@/client/features/outreach/outreachUi";
import { formatRelativeTime } from "@/client/lib/relative-time";
import { getStandardErrorMessage } from "@/client/lib/error-messages";
import {
  getOutreachFavicons,
  getOutreachSnapshot,
} from "@/serverFunctions/outreach";
import {
  filterOutreachProspects,
  type OutreachAngle,
  OUTREACH_ATTENTION_LABELS,
  OUTREACH_FILTERS,
  OUTREACH_TABS,
  outreachAttention,
  type OutreachFilter,
  outreachFilterCounts,
  outreachLinks,
  type OutreachProspect,
  outreachReplyQueue,
  type OutreachSnapshot,
  type OutreachSortKey,
  sortOutreachProspects,
  type OutreachTab,
} from "@/shared/outreach";

const DESCRIPTION =
  "Manage prospects, approve emails and track replies and earned links.";

export function OutreachPage({
  projectId,
  tab,
  prospectNumber,
  onTab,
  onProspect,
}: {
  projectId: string;
  tab: OutreachTab;
  prospectNumber: number | undefined;
  onTab: (tab: OutreachTab) => void;
  onProspect: (number: number | undefined) => void;
}) {
  const snapshotQuery = useQuery({
    queryKey: outreachQueryKey(projectId),
    queryFn: () => getOutreachSnapshot({ data: { projectId } }),
    // Approvals and sends must act on the current text.
    staleTime: 0,
  });
  const faviconsQuery = useQuery({
    queryKey: outreachFaviconsKey(projectId),
    queryFn: () => getOutreachFavicons({ data: { projectId } }),
    staleTime: 10 * 60_000,
  });
  const favicons = faviconsQuery.data ?? {};

  if (snapshotQuery.isPending) {
    return (
      <PageFrame head={<PageHead title="Outreach" description={DESCRIPTION} />}>
        <Panel>
          <div className="o-load-line" role="status">
            <Spinner />
            Loading outreach…
          </div>
        </Panel>
      </PageFrame>
    );
  }
  if (snapshotQuery.isError) {
    return (
      <PageFrame head={<PageHead title="Outreach" description={DESCRIPTION} />}>
        <Panel>
          <SectionMessage
            icon={WarningIcon}
            tone="bad"
            title="Couldn't load outreach"
            actions={
              <Btn
                size="sm"
                pending={snapshotQuery.isFetching}
                icon={<ArrowClockwiseIcon aria-hidden />}
                onClick={() => void snapshotQuery.refetch()}
              >
                Try again
              </Btn>
            }
          >
            {getStandardErrorMessage(
              snapshotQuery.error,
              "Failed to load outreach",
            )}
          </SectionMessage>
        </Panel>
      </PageFrame>
    );
  }

  const data = snapshotQuery.data;
  const selected = data.prospects.find((p) => p.number === prospectNumber);
  const { limits, settings } = data;
  const replies = outreachReplyQueue(data.prospects);

  return (
    <>
      <PageFrame
        head={
          <PageHead
            title="Outreach"
            description={DESCRIPTION}
            actions={
              <p
                className="text-(--o-ink-2)"
                title={`Days and weeks in ${limits.timeZoneLabel}`}
              >
                Sent today{" "}
                <span className="font-medium text-(--o-ink) tabular-nums">
                  {limits.sentToday}/{limits.dailyMax}
                </span>{" "}
                · this week{" "}
                <span className="font-medium text-(--o-ink) tabular-nums">
                  {limits.sentWeek}/{limits.weeklyMax}
                </span>
              </p>
            }
          />
        }
      >
        <div className="o-or-tabs">
          <Seg
            label="Outreach sections"
            value={tab}
            onChange={onTab}
            options={OUTREACH_TABS.map((item) => ({
              value: item.value,
              label:
                item.value === "replies" && replies.length ? (
                  <span className="inline-flex items-center gap-1.5">
                    {item.label}
                    <span className="o-badge">{replies.length}</span>
                  </span>
                ) : (
                  item.label
                ),
            }))}
          />
        </div>

        {tab === "overview" ? (
          <Overview
            projectId={projectId}
            data={data}
            favicons={favicons}
            current={prospectNumber}
            onProspect={onProspect}
            onTab={onTab}
          />
        ) : tab === "prospects" ? (
          <ProspectsTable
            prospects={data.prospects}
            favicons={favicons}
            angles={data}
            current={prospectNumber}
            onProspect={onProspect}
          />
        ) : tab === "scheduled" ? (
          <ScheduledTab
            projectId={projectId}
            favicons={favicons}
            onProspect={onProspect}
            onSettings={() => onTab("settings")}
          />
        ) : tab === "replies" ? (
          <Panel>
            <PanelHead title="Replies to answer" count={replies.length}>
              <span className="o-hint">
                The agent drafts each answer; you approve it like any other
                email.
              </span>
            </PanelHead>
            <ProspectList
              prospects={replies}
              favicons={favicons}
              empty={{
                icon: ChatsIcon,
                title: "No replies waiting",
                text: "Replies that need an answer show here.",
              }}
              detail={(p) => (
                <>
                  <span className="text-(--o-ink-3)">{p.replyAt} · </span>
                  {p.replySummary}
                </>
              )}
              onProspect={onProspect}
            />
          </Panel>
        ) : tab === "links" ? (
          <LinksPanel
            projectId={projectId}
            prospects={data.prospects}
            favicons={favicons}
            onProspect={onProspect}
          />
        ) : (
          <OutreachSettingsForm
            key={data.readAt}
            projectId={projectId}
            settings={settings}
          />
        )}
      </PageFrame>

      {selected ? (
        <OutreachProspectPanel
          key={selected.number}
          projectId={projectId}
          prospect={selected}
          favicon={favicons[selected.number]}
          angles={data.angles}
          limits={limits}
          settings={settings}
          onClose={() => onProspect(undefined)}
        />
      ) : null}
    </>
  );
}

const OWNER_BUTTON: Partial<
  Record<NonNullable<OutreachProspect["attention"]>, string>
> = {
  approval: "Review",
  reapprove: "Review",
  "low-score": "Decide",
};

// The reason's dot: amber waits on your decision, blue on a reply or the next
// email, red is a link we lost.
const ATTENTION_DOTS: Record<
  NonNullable<OutreachProspect["attention"]>,
  "warn" | "info" | "bad"
> = {
  approval: "warn",
  reapprove: "warn",
  "low-score": "warn",
  reply: "info",
  "follow-up": "info",
  "link-lost": "bad",
};

type WaitingOn = "all" | "owner" | "agent";

const OVERVIEW_SORT_KEYS: OutreachSortKey[] = [
  "site",
  "angle",
  "score",
  "traffic",
  "lastAction",
];

function Overview({
  projectId,
  data,
  favicons,
  current,
  onProspect,
  onTab,
}: {
  projectId: string;
  data: OutreachSnapshot;
  favicons: Record<number, string>;
  current: number | undefined;
  onProspect: (number: number) => void;
  onTab: (tab: OutreachTab) => void;
}) {
  const schedule = useOutreachSchedule(projectId);
  const [waitingOn, setWaitingOn] = useState<WaitingOn>("all");
  const [reasons, setReasons] = useState<string[]>([]);
  const [angleKeys, setAngleKeys] = useState<string[]>([]);
  const [sort, setSort] = useState<GridSort | undefined>();
  const angleMap = useMemo(
    () => new Map(data.angles.map((angle) => [angle.key, angle])),
    [data.angles],
  );
  const attention = outreachAttention(data.prospects);
  const yours = attention.filter((p) => p.action.who === "owner").length;
  const { settings } = data;
  const setupMissing = !settings.siteUrl || settings.linkDomains.length === 0;

  // Each chip group counts what the other filters leave, so the numbers say
  // what a click would show.
  const shown = attention.filter(
    (p) =>
      waitingOn === "all" ||
      (waitingOn === "owner") === (p.action.who === "owner"),
  );
  const matchesReason = (p: OutreachProspect) =>
    reasons.length === 0 || reasons.includes(p.attention ?? "");
  const matchesAngle = (p: OutreachProspect) =>
    angleKeys.length === 0 || angleKeys.includes(angleKeyOf(p));
  const reasonChips: RailChip[] = Object.entries(OUTREACH_ATTENTION_LABELS)
    .map(([value, label]) => ({
      value,
      label,
      count: shown.filter((p) => matchesAngle(p) && p.attention === value)
        .length,
    }))
    .filter((chip) => chip.count > 0 || reasons.includes(chip.value));
  const filtered = shown.filter((p) => matchesReason(p) && matchesAngle(p));
  const rows = sort
    ? sortOutreachProspects(
        filtered,
        OVERVIEW_SORT_KEYS.find((key) => key === sort.field) ?? "default",
        sort.dir,
      )
    : filtered;
  const filtering =
    waitingOn !== "all" || reasons.length > 0 || angleKeys.length > 0;
  const clearFilters = () => {
    setWaitingOn("all");
    setReasons([]);
    setAngleKeys([]);
  };

  const columns: GridColumn<OutreachProspect>[] = [
    {
      id: "site",
      header: "Prospect",
      width: "minmax(220px, 2fr)",
      sortable: true,
      cell: (p) => (
        <span className="flex min-w-0 items-center gap-2">
          <Favicon src={favicons[p.number]} domain={p.domain} />
          <span className="truncate" title={p.prospect}>
            <ProspectName number={p.number} name={p.prospect} />
          </span>
        </span>
      ),
    },
    {
      id: "angle",
      header: "Angle",
      width: "minmax(120px, 170px)",
      sortable: true,
      hideBelow: 760,
      cell: (p) => (
        <AnglePill
          prospect={p}
          angles={angleMap}
          pressed={angleKeys.includes(angleKeyOf(p))}
          onToggle={(key) => setAngleKeys((keys) => toggleValue(keys, key))}
        />
      ),
    },
    {
      id: "reason",
      header: "Waiting for",
      width: "minmax(150px, 190px)",
      cell: (p) =>
        p.attention ? (
          <span className="inline-flex min-w-0 items-center gap-1.5 text-xs">
            <Dot tone={ATTENTION_DOTS[p.attention]} />
            <span className="truncate">
              {OUTREACH_ATTENTION_LABELS[p.attention]}
            </span>
          </span>
        ) : null,
    },
    {
      id: "score",
      header: "Score",
      width: "72px",
      align: "end",
      sortable: true,
      help: "Out of 10; 7 or more is worth sending first",
      cell: (p) => <ScorePill prospect={p} />,
    },
    {
      id: "traffic",
      header: "Traffic",
      width: "88px",
      align: "end",
      sortable: true,
      hideBelow: 1200,
      help: "Their site's estimated monthly organic traffic",
      cell: (p) => formatNumber(p.metrics?.traffic),
    },
    {
      id: "lastAction",
      header: "Last step",
      width: "120px",
      sortable: true,
      hideBelow: 1100,
      cell: (p) =>
        p.lastAction ? (
          <span
            className="text-xs text-(--o-ink-2)"
            title={`${p.lastAction.label}, ${formatDateTime(p.lastAction.at)}`}
          >
            {formatRelativeTime(p.lastAction.at)}
          </span>
        ) : (
          <span className="o-nil">—</span>
        ),
    },
    {
      id: "next",
      header: "Next",
      width: "minmax(110px, 180px)",
      align: "end",
      cell: (p) => {
        const button = p.attention ? OWNER_BUTTON[p.attention] : null;
        return button && p.action.who === "owner" ? (
          <Btn
            variant="quiet"
            size="sm"
            className="text-(--o-accent-text)"
            onClick={(event) => {
              event.stopPropagation();
              onProspect(p.number);
            }}
          >
            {button}
          </Btn>
        ) : (
          <ActionPill prospect={p} />
        );
      },
    },
  ];

  if (schedule.isPending) {
    return (
      <div
        className="o-ghost h-40"
        role="status"
        aria-label="Loading overview"
      />
    );
  }

  return (
    <>
      {setupMissing || !settings.mailReady ? (
        <Note
          tone="warn"
          action={
            <Btn
              variant="quiet"
              size="sm"
              icon={<SlidersHorizontalIcon aria-hidden />}
              onClick={() => onTab("settings")}
            >
              Settings
            </Btn>
          }
        >
          {setupMissing
            ? "Set the site and link domains so link checks know what to look for."
            : `Sending from the app is off. ${settings.mailProblem ?? ""} Drafts and approvals still work.`}
        </Note>
      ) : null}

      {schedule.data ? (
        <ScheduleStrip
          view={schedule.data}
          projectId={projectId}
          onOpen={() => onTab("scheduled")}
        />
      ) : null}

      <Panel>
        <PanelHead
          title="Needs attention"
          count={
            attention.length === 0
              ? null
              : filtering
                ? `${rows.length} of ${attention.length}`
                : attention.length
          }
        >
          {attention.length ? (
            <Seg
              label="Waiting on"
              size="sm"
              value={waitingOn}
              onChange={setWaitingOn}
              options={[
                {
                  value: "all",
                  label: <Counted label="All" n={attention.length} />,
                },
                { value: "owner", label: <Counted label="You" n={yours} /> },
                {
                  value: "agent",
                  label: <Counted label="Agent" n={attention.length - yours} />,
                },
              ]}
            />
          ) : null}
        </PanelHead>
        {attention.length === 0 ? (
          <SectionMessage
            icon={ChecksIcon}
            title="No prospects need attention"
            compact
            divider
          >
            Prospects that need a draft, approval or follow-up will appear here.
          </SectionMessage>
        ) : (
          <>
            <div className="o-or-rail">
              <ChipGroup
                label="Reason"
                chips={reasonChips}
                selected={reasons}
                onChange={setReasons}
              />
              <span className="o-or-rail-gap" aria-hidden />
              <ChipGroup
                label="Angle"
                chips={angleChips(shown.filter(matchesReason), data.angles)}
                selected={angleKeys}
                onChange={setAngleKeys}
              />
              {filtering ? (
                <Btn variant="quiet" size="sm" onClick={clearFilters}>
                  Clear filters
                </Btn>
              ) : null}
            </div>
            {rows.length === 0 ? (
              <SectionMessage
                icon={MagnifyingGlassMinusIcon}
                title="Nothing matches these filters"
                compact
                divider
                actions={
                  <Btn size="sm" onClick={clearFilters}>
                    Clear filters
                  </Btn>
                }
              >
                Another reason or angle may still need you.
              </SectionMessage>
            ) : (
              <DataGrid
                label="Needs attention"
                columns={columns}
                rows={rows}
                getRowId={(p) => String(p.number)}
                sort={sort}
                onSort={(field) =>
                  setSort((currentSort) =>
                    currentSort?.field !== field
                      ? { field, dir: "desc" }
                      : currentSort.dir === "desc"
                        ? { field, dir: "asc" }
                        : undefined,
                  )
                }
                currentRowId={current === undefined ? null : String(current)}
                onRowOpen={(p) => onProspect(p.number)}
              />
            )}
          </>
        )}
      </Panel>

      <OutreachAnalytics projectId={projectId} />
    </>
  );
}

function Counted({ label, n }: { label: string; n: number }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      {label}
      <span className="text-(--o-ink-3) tabular-nums">{n}</span>
    </span>
  );
}

const SORT_KEYS: OutreachSortKey[] = [
  "number",
  "site",
  "theirPage",
  "ourPage",
  "angle",
  "score",
  "authority",
  "traffic",
  "status",
  "lastAction",
];

function prospectColumns(
  favicons: Record<number, string>,
  angles: Map<string, OutreachAngle>,
  angleKeys: string[],
  onAngle: (key: string) => void,
): GridColumn<OutreachProspect>[] {
  return [
    {
      id: "number",
      header: "#",
      width: "56px",
      sortable: true,
      hideBelow: 640,
      cell: (p) => (
        <span className="text-(--o-ink-3) tabular-nums">{p.number}</span>
      ),
    },
    {
      id: "site",
      header: "Prospect",
      width: "minmax(180px, 1.4fr)",
      sortable: true,
      cell: (p) => (
        <span className="flex min-w-0 items-center gap-2">
          <Favicon src={favicons[p.number]} domain={p.domain} />
          <span className="truncate" title={p.prospect}>
            {p.prospect}
          </span>
        </span>
      ),
    },
    {
      id: "theirPage",
      header: "Their page",
      width: "minmax(160px, 1fr)",
      sortable: true,
      hideBelow: 1180,
      cell: (p) => <span title={p.theirPage}>{p.theirPageTitle}</span>,
    },
    {
      id: "ourPage",
      header: "Our page",
      width: "minmax(120px, 0.8fr)",
      sortable: true,
      hideBelow: 1440,
      cell: (p) => <span title={p.ourPage}>{p.ourPage}</span>,
    },
    {
      id: "angle",
      header: "Angle",
      width: "minmax(120px, 170px)",
      sortable: true,
      hideBelow: 980,
      cell: (p) => (
        <AnglePill
          prospect={p}
          angles={angles}
          pressed={angleKeys.includes(angleKeyOf(p))}
          onToggle={onAngle}
        />
      ),
    },
    {
      id: "score",
      header: "Score",
      width: "72px",
      align: "end",
      sortable: true,
      cell: (p) => <ScorePill prospect={p} />,
    },
    {
      id: "authority",
      header: "Auth.",
      width: "72px",
      align: "end",
      sortable: true,
      hideBelow: 1440,
      cell: (p) => formatNumber(p.metrics?.authority),
    },
    {
      id: "traffic",
      header: "Traffic",
      width: "88px",
      align: "end",
      sortable: true,
      hideBelow: 1440,
      cell: (p) => formatNumber(p.metrics?.traffic),
    },
    {
      id: "status",
      header: "Status",
      width: "150px",
      sortable: true,
      cell: (p) => <StatusBadge prospect={p} />,
    },
    {
      id: "lastAction",
      header: "Last action",
      width: "200px",
      sortable: true,
      hideBelow: 1560,
      cell: (p) =>
        p.lastAction ? (
          <span className="text-xs text-(--o-ink-2)">
            {p.lastAction.label}, {formatDateTime(p.lastAction.at)}
          </span>
        ) : (
          <span className="o-nil">—</span>
        ),
    },
    {
      id: "next",
      header: "Next",
      width: "minmax(120px, 200px)",
      hideBelow: 640,
      cell: (p) => <ActionPill prospect={p} />,
    },
  ];
}

function ProspectsTable({
  prospects,
  favicons,
  angles,
  current,
  onProspect,
}: {
  prospects: OutreachProspect[];
  favicons: Record<number, string>;
  angles: Pick<OutreachSnapshot, "angles">;
  current: number | undefined;
  onProspect: (number: number) => void;
}) {
  const [filter, setFilter] = useState<OutreachFilter>("active");
  const [query, setQuery] = useState("");
  const [angleKeys, setAngleKeys] = useState<string[]>([]);
  const [sort, setSort] = useState<{
    key: OutreachSortKey;
    direction: "asc" | "desc";
  }>({ key: "default", direction: "desc" });
  const counts = outreachFilterCounts(prospects);
  const columns = useMemo(
    () =>
      prospectColumns(
        favicons,
        new Map(angles.angles.map((angle) => [angle.key, angle])),
        angleKeys,
        (key) => setAngleKeys((keys) => toggleValue(keys, key)),
      ),
    [favicons, angles, angleKeys],
  );
  const listed = useMemo(
    () => filterOutreachProspects(prospects, filter, query),
    [prospects, filter, query],
  );
  const rows = useMemo(
    () =>
      sortOutreachProspects(
        angleKeys.length
          ? listed.filter((p) => angleKeys.includes(angleKeyOf(p)))
          : listed,
        sort.key,
        sort.direction,
      ),
    [listed, angleKeys, sort],
  );

  return (
    <Panel className="o-results">
      <header className="o-res-head">
        <h2 className="o-sr">Prospects</h2>
        <Seg
          label="Show"
          value={filter}
          onChange={setFilter}
          options={OUTREACH_FILTERS.map((item) => ({
            value: item.value,
            label: (
              <span className="inline-flex items-center gap-1.5">
                {item.label}
                <span className="text-(--o-ink-3) tabular-nums">
                  {counts[item.value]}
                </span>
              </span>
            ),
          }))}
        />
        <span className="o-grow" />
        <label className="o-field w-full sm:w-64">
          <MagnifyingGlassIcon aria-hidden />
          <input
            placeholder="Search site, page, contact"
            aria-label="Search prospects"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </label>
      </header>
      {prospects.length ? (
        <div className="o-or-rail">
          <ChipGroup
            label="Angle"
            chips={angleChips(listed, angles.angles)}
            selected={angleKeys}
            onChange={setAngleKeys}
          />
        </div>
      ) : null}
      {prospects.length === 0 ? (
        <SectionMessage icon={UsersThreeIcon} title="No prospects yet" divider>
          Ask your agent to find some with the link-outreach skill
          (add_outreach_prospect).
        </SectionMessage>
      ) : rows.length === 0 ? (
        <SectionMessage
          icon={MagnifyingGlassMinusIcon}
          title="No prospects match"
          divider
          actions={
            query ? (
              <Btn size="sm" onClick={() => setQuery("")}>
                Clear search
              </Btn>
            ) : angleKeys.length ? (
              <Btn size="sm" onClick={() => setAngleKeys([])}>
                All angles
              </Btn>
            ) : filter === "all" ? null : (
              <Btn size="sm" onClick={() => setFilter("all")}>
                Show all
              </Btn>
            )
          }
        >
          {query
            ? `Nothing in this list matches “${query}”.`
            : "Nothing in this list yet."}
        </SectionMessage>
      ) : (
        <DataGrid
          label="Prospects"
          columns={columns}
          rows={rows}
          getRowId={(p) => String(p.number)}
          sort={
            sort.key === "default"
              ? undefined
              : { field: sort.key, dir: sort.direction }
          }
          onSort={(field) => {
            const key = SORT_KEYS.find((item) => item === field);
            if (!key) return;
            setSort((currentSort) => ({
              key,
              direction:
                currentSort.key === key && currentSort.direction === "desc"
                  ? "asc"
                  : "desc",
            }));
          }}
          currentRowId={current === undefined ? null : String(current)}
          onRowOpen={(p) => onProspect(p.number)}
        />
      )}
    </Panel>
  );
}

function LinksPanel({
  projectId,
  prospects,
  favicons,
  onProspect,
}: {
  projectId: string;
  prospects: OutreachProspect[];
  favicons: Record<number, string>;
  onProspect: (number: number) => void;
}) {
  const rows = [
    ...outreachLinks(prospects),
    ...prospects.filter((p) => p.linkLost && p.status !== "linked"),
  ];
  return (
    <Panel>
      <PanelHead title="Links" count={rows.length || null}>
        <span className="o-hint">
          Links found on prospects&rsquo; pages, and any that disappeared since.
        </span>
      </PanelHead>
      <ProspectList
        prospects={rows}
        favicons={favicons}
        empty={{
          icon: LinkIcon,
          title: "No links yet",
          text: "A link check marks a prospect linked when it finds one.",
        }}
        detail={(p) => (
          <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
            <a
              className="min-w-0 truncate text-(--o-accent-text) underline-offset-4 hover:underline"
              href={p.linkUrl || p.theirPage}
              target="_blank"
              rel="noreferrer noopener"
              onClick={(event) => event.stopPropagation()}
            >
              {p.linkUrl || p.theirPage}
            </a>
            {p.rel ? <Tag>{p.rel}</Tag> : null}
            {p.linkLost ? (
              <span className="text-xs text-(--o-bad)">Lost</span>
            ) : null}
            <span className="text-xs text-(--o-ink-3)">
              checked {p.linkCheckedAt || "never"}
            </span>
            {/* Fork addition: PostHog visits and signups. */}
            <LinkTrafficInline projectId={projectId} number={p.number} />
          </span>
        )}
        onProspect={onProspect}
      />
    </Panel>
  );
}

function ProspectList({
  prospects,
  favicons,
  empty,
  detail,
  onProspect,
}: {
  prospects: OutreachProspect[];
  favicons: Record<number, string>;
  empty: {
    icon: typeof LinkIcon;
    title: string;
    text: string;
  };
  detail: (prospect: OutreachProspect) => ReactNode;
  onProspect: (number: number) => void;
}) {
  if (prospects.length === 0) {
    return (
      <SectionMessage icon={empty.icon} title={empty.title} compact divider>
        {empty.text}
      </SectionMessage>
    );
  }
  return (
    <RowList>
      {prospects.map((p) => (
        <li
          key={p.number}
          className="flex cursor-pointer items-start gap-3 px-5 py-3 transition-colors hover:bg-(--o-hover)"
          onClick={() => onProspect(p.number)}
        >
          <span className="mt-0.5">
            <Favicon src={favicons[p.number]} domain={p.domain} />
          </span>
          <div className="min-w-0 flex-1 space-y-0.5">
            <div className="truncate font-medium">
              <ProspectName number={p.number} name={p.prospect} />
            </div>
            <div className="min-w-0 break-words text-(--o-ink-2)">
              {detail(p)}
            </div>
          </div>
          <span className="shrink-0">
            <StatusBadge prospect={p} />
          </span>
        </li>
      ))}
    </RowList>
  );
}
