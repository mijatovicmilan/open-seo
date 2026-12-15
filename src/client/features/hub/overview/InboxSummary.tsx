import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { CheckIcon, TrayIcon } from "@phosphor-icons/react";
import { toast } from "sonner";
import { fmtInt, SectionMessage } from "@/client/components/optic";
import {
  DashPanel,
  PanelError,
  PanelLink,
} from "@/client/features/dashboard/parts";
import { formatRelativeTime } from "@/client/lib/relative-time";
import {
  actOnDiscoveryInsight,
  markDiscoveryInsightsSeen,
} from "@/serverFunctions/hub-discovery";
import { DismissDialog } from "../discovery/DismissDialog";
import {
  discoveryInboxOptions,
  type InboxItem,
} from "../discovery/discoveryQueries";
import { FIRST, GhostList, Insight, type Action } from "../discovery/Insight";

// Seenly growth hub, dashboard overview (fork feature, see
// FORK-CHANGES.md): the inbox's best open insights, with the same actions
// as in Discovery. Shown is seen, as it is there: one the owner only ever
// sees here does not expire unseen.

const icon = <TrayIcon className="o-dash-src-ic" aria-hidden />;

/** The panel while the page loads. */
export function InboxGhost() {
  return (
    <DashPanel id="hub-inbox" title="Inbox" icon={icon} wide>
      <GhostList />
    </DashPanel>
  );
}

export function InboxSummary({ projectId }: { projectId: string }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const query = useQuery(discoveryInboxOptions(projectId));
  const [dismissing, setDismissing] = useState<InboxItem | null>(null);
  const marked = useRef(new Set<string>());
  const inboxKey = discoveryInboxOptions(projectId).queryKey;

  const act = useMutation({
    mutationFn: (input: { id: string; action: Action; reason?: string }) =>
      actOnDiscoveryInsight({ data: { projectId, ...input } }),
    onSuccess: (result) => {
      if (!result.ok) toast.error(result.message);
      setDismissing(null);
      return queryClient.invalidateQueries({ queryKey: inboxKey });
    },
  });

  const open = query.data?.open ?? [];
  const shown = open.slice(0, FIRST);
  const fresh = shown
    .filter((item) => item.state === "new" && !marked.current.has(item.id))
    .map((item) => item.id)
    .join(",");
  useEffect(() => {
    if (!fresh) return;
    const ids = fresh.split(",");
    for (const id of ids) marked.current.add(id);
    void markDiscoveryInsightsSeen({ data: { projectId, ids } });
  }, [fresh, projectId]);

  const toDiscovery = (search: Record<string, string>) =>
    void navigate({
      to: "/p/$projectId/discovery",
      params: { projectId },
      search,
    });

  const data = query.data;
  return (
    <DashPanel
      id="hub-inbox"
      title="Inbox"
      icon={icon}
      meta={data ? `${fmtInt(open.length)} open` : undefined}
      action={
        <PanelLink to="/p/$projectId/discovery" params={{ projectId }}>
          Discovery
        </PanelLink>
      }
      wide
    >
      {query.isError && !data ? (
        <PanelError
          title="Couldn't load the inbox"
          error={query.error}
          onRetry={() => void query.refetch()}
          retrying={query.isFetching}
        />
      ) : !data ? (
        <GhostList />
      ) : !data.lastRunAt && open.length === 0 ? (
        <SectionMessage
          icon={TrayIcon}
          title="The rules have not run yet"
          compact
          divider
        >
          Once a day the inbox reads every connected source and files what needs
          you. Discovery can run them now.
        </SectionMessage>
      ) : open.length === 0 ? (
        <SectionMessage
          icon={CheckIcon}
          tone="ok"
          title="Nothing needs you"
          compact
          divider
        >
          {data.lastRunAt
            ? `The rules last ran ${formatRelativeTime(data.lastRunAt)}.`
            : undefined}
        </SectionMessage>
      ) : (
        <ul className="m-0 list-none p-0">
          {shown.map((item) => (
            <Insight
              key={item.id}
              item={item}
              busy={act.isPending && act.variables?.id === item.id}
              onOpenPage={(path) => toDiscovery({ page: path })}
              onShowFilter={(filter) => toDiscovery({ filter })}
              onAct={(action) => {
                if (action === "dismiss") setDismissing(item);
                else act.mutate({ id: item.id, action });
              }}
            />
          ))}
        </ul>
      )}
      {open.length > FIRST ? (
        <footer className="o-res-foot">
          <span className="o-tnum">
            {FIRST} of {fmtInt(open.length)}
          </span>
          <PanelLink to="/p/$projectId/discovery" params={{ projectId }}>
            {`${fmtInt(open.length - FIRST)} more in Discovery`}
          </PanelLink>
        </footer>
      ) : null}
      <DismissDialog
        key={dismissing?.id ?? "none"}
        item={dismissing}
        busy={act.isPending}
        onClose={() => setDismissing(null)}
        onDismiss={(reason) =>
          dismissing &&
          act.mutate({ id: dismissing.id, action: "dismiss", reason })
        }
      />
    </DashPanel>
  );
}
