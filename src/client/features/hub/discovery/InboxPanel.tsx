import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowClockwiseIcon, CheckIcon, TrayIcon } from "@phosphor-icons/react";
import { toast } from "sonner";
import {
  Btn,
  fmtInt,
  GlassDialog,
  Panel,
  PanelHead,
  SectionMessage,
  Seg,
} from "@/client/components/optic";
import { LoadError } from "@/client/features/settings/optic/layout";
import { formatRelativeTime } from "@/client/lib/relative-time";
import { refreshHubConnector } from "@/serverFunctions/hub";
import {
  actOnDiscoveryInsight,
  markDiscoveryInsightsSeen,
} from "@/serverFunctions/hub-discovery";
import type { DiscoveryFilter } from "@/types/schemas/hub-discovery";
import { hubSourcesQueryKey } from "../hubQueries";
import { discoveryInboxOptions, type InboxItem } from "./discoveryQueries";
import { FIRST, GhostList, Insight, type Action } from "./Insight";

// Seenly growth hub, Discovery (fork feature, see FORK-CHANGES.md): the
// inbox. Open insights best value per effort first, each with its evidence
// and sources; done, snoozed for a week, or dismissed with a reason. Opening
// the inbox marks its new insights seen; one nobody sees for 14 days
// expires. It shows the first few and the rest on request, so its loading
// shape is its usual size and the pages under it stay in view.

type Tab = "open" | "snoozed" | "closed";
export function InboxPanel({
  projectId,
  onOpenPage,
  onShowFilter,
}: {
  projectId: string;
  onOpenPage: (path: string) => void;
  onShowFilter: (filter: DiscoveryFilter) => void;
}) {
  const queryClient = useQueryClient();
  const query = useQuery(discoveryInboxOptions(projectId));
  const [tab, setTab] = useState<Tab>("open");
  const [all, setAll] = useState(false);
  const [dismissing, setDismissing] = useState<InboxItem | null>(null);
  const [reason, setReason] = useState("");
  const marked = useRef(new Set<string>());
  const inboxKey = discoveryInboxOptions(projectId).queryKey;

  const act = useMutation({
    mutationFn: (input: { id: string; action: Action; reason?: string }) =>
      actOnDiscoveryInsight({ data: { projectId, ...input } }),
    onSuccess: (result) => {
      if (!result.ok) toast.error(result.message);
      setDismissing(null);
      setReason("");
      return queryClient.invalidateQueries({ queryKey: inboxKey });
    },
  });
  const run = useMutation({
    mutationFn: () =>
      refreshHubConnector({ data: { projectId, connector: "insights" } }),
    onSuccess: (result) => {
      if (!result.ok) toast.error(result.message);
      return Promise.all([
        queryClient.invalidateQueries({ queryKey: inboxKey }),
        queryClient.invalidateQueries({
          queryKey: hubSourcesQueryKey(projectId),
        }),
      ]);
    },
  });

  // Opening the inbox is seeing it. The "New" marks stay until it reloads.
  const fresh = (query.data?.open ?? [])
    .filter((item) => item.state === "new" && !marked.current.has(item.id))
    .map((item) => item.id);
  const freshKey = fresh.join(",");
  useEffect(() => {
    if (!freshKey) return;
    const ids = freshKey.split(",");
    for (const id of ids) marked.current.add(id);
    void markDiscoveryInsightsSeen({
      data: { projectId, ids: ids.slice(0, 90) },
    });
  }, [freshKey, projectId]);

  const data = query.data;
  const lists = {
    open: data?.open ?? [],
    snoozed: data?.snoozed ?? [],
    closed: data?.closed ?? [],
  };
  const items = lists[tab];
  const shown = all ? items : items.slice(0, FIRST);
  const neverRan =
    data &&
    !data.lastRunAt &&
    lists.open.length + lists.snoozed.length + lists.closed.length === 0;

  return (
    <Panel labelledBy="discovery-inbox">
      <PanelHead
        id="discovery-inbox"
        title="Inbox"
        count={data ? fmtInt(lists.open.length) : undefined}
        actions={
          <Seg<Tab>
            size="sm"
            label="Show"
            value={tab}
            onChange={(next) => {
              setTab(next);
              setAll(false);
            }}
            options={[
              { value: "open", label: "Open" },
              {
                value: "snoozed",
                label:
                  `Snoozed ${data ? fmtInt(lists.snoozed.length) : ""}`.trim(),
              },
              { value: "closed", label: "Closed" },
            ]}
          />
        }
      />
      {query.isError && !data ? (
        <LoadError
          error={query.error}
          fallback="The inbox could not be loaded."
          onRetry={() => void query.refetch()}
          retrying={query.isFetching}
        />
      ) : !data ? (
        <GhostList />
      ) : neverRan ? (
        <SectionMessage
          icon={TrayIcon}
          divider
          title="The rules have not run yet"
          actions={
            <Btn
              variant="primary"
              pending={run.isPending}
              icon={<ArrowClockwiseIcon aria-hidden />}
              onClick={() => run.mutate()}
            >
              Run now
            </Btn>
          }
        >
          Once a day the inbox reads every connected source and files what needs
          you: pages AI bots read but nobody visits from AI, pages Google does
          not index, crawler errors, falling search clicks and pages that
          convert but get little traffic.
        </SectionMessage>
      ) : items.length === 0 ? (
        <SectionMessage
          compact
          divider
          icon={tab === "open" ? CheckIcon : undefined}
          tone={tab === "open" ? "ok" : "neutral"}
          title={
            tab === "open"
              ? "Nothing needs you"
              : tab === "snoozed"
                ? "Nothing snoozed"
                : "Nothing closed in the last 30 days"
          }
        >
          {tab === "open" && data.lastRunAt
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
              onOpenPage={onOpenPage}
              onShowFilter={onShowFilter}
              onAct={(action) => {
                if (action === "dismiss") setDismissing(item);
                else act.mutate({ id: item.id, action });
              }}
            />
          ))}
        </ul>
      )}
      {data && items.length > FIRST ? (
        <footer className="o-res-foot">
          <span className="o-tnum">
            {all
              ? `All ${fmtInt(items.length)}`
              : `${FIRST} of ${fmtInt(items.length)}`}
          </span>
          <Btn size="sm" variant="quiet" onClick={() => setAll(!all)}>
            {all ? "Show fewer" : `Show ${fmtInt(items.length - FIRST)} more`}
          </Btn>
        </footer>
      ) : null}
      <GlassDialog
        open={dismissing !== null}
        title="Dismiss this insight"
        description={dismissing?.title}
        busy={act.isPending}
        onClose={() => setDismissing(null)}
        actions={
          <>
            <Btn variant="quiet" onClick={() => setDismissing(null)}>
              Cancel
            </Btn>
            <Btn
              variant="primary"
              pending={act.isPending}
              onClick={() =>
                dismissing &&
                act.mutate({
                  id: dismissing.id,
                  action: "dismiss",
                  reason,
                })
              }
            >
              Dismiss
            </Btn>
          </>
        }
      >
        <label className="block">
          <span className="text-xs text-(--o-ink-2)">
            Why (optional, kept with it)
          </span>
          <textarea
            className="o-input mt-1.5 min-h-20 w-full"
            maxLength={300}
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            placeholder="The page is meant to stay out of search"
          />
        </label>
      </GlassDialog>
    </Panel>
  );
}
