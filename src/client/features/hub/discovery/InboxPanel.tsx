import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowClockwiseIcon,
  CheckIcon,
  ClockIcon,
  TrayIcon,
  XIcon,
} from "@phosphor-icons/react";
import { toast } from "sonner";
import {
  Btn,
  cssVars,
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
import { hubSourcesQueryKey } from "../hubQueries";
import {
  discoveryInboxOptions,
  SEVERITY_COLOR,
  type InboxItem,
} from "./discoveryQueries";

// Seenly growth hub, Discovery (fork feature, see FORK-CHANGES.md): the
// inbox. Open insights best value per effort first, each with its evidence
// and sources; done, snoozed for a week, or dismissed with a reason. Opening
// the inbox marks its new insights seen; one nobody sees for 14 days
// expires.

type Tab = "open" | "snoozed" | "closed";
type Action = "done" | "dismiss" | "snooze" | "reopen";

const STATE_LABEL: Record<InboxItem["state"], string> = {
  new: "New",
  seen: "Open",
  snoozed: "Snoozed",
  done: "Done",
  dismissed: "Dismissed",
  resolved: "Resolved",
  withdrawn: "Cleared by itself",
  expired: "Expired unseen",
};

function Insight({
  item,
  busy,
  onAct,
  onOpenPage,
}: {
  item: InboxItem;
  busy: boolean;
  onAct: (action: Action) => void;
  onOpenPage: (path: string) => void;
}) {
  const open = item.state === "new" || item.state === "seen";
  const reopenable =
    item.state === "done" ||
    item.state === "dismissed" ||
    item.state === "snoozed" ||
    item.state === "expired";
  return (
    <li className="grid grid-cols-[var(--o-lead-ic)_minmax(0,1fr)] gap-x-(--o-lead-gap) px-(--o-pad) py-3 shadow-[inset_0_1px_0_var(--o-line)]">
      <span className="grid h-5 place-items-center">
        <i
          className="o-dot"
          style={cssVars({ "--c": SEVERITY_COLOR[item.severity] ?? "" })}
          aria-hidden
        />
      </span>
      <div className="min-w-0">
        <div className="flex flex-wrap items-baseline gap-x-2">
          <h3 className="m-0 min-w-0 text-[13px] leading-5 font-medium text-(--o-ink)">
            {item.title}
          </h3>
          {item.state !== "seen" ? (
            <span className="text-xs text-(--o-ink-3)">
              {STATE_LABEL[item.state]}
              {item.state === "dismissed" && item.dismissReason
                ? `: ${item.dismissReason}`
                : ""}
            </span>
          ) : null}
        </div>
        {item.body ? (
          <p className="mt-0.5 mb-0 text-[13px] leading-5 text-(--o-ink-2)">
            {item.body}
          </p>
        ) : null}
        <p className="mt-1 mb-0 text-xs leading-4 text-(--o-ink-3)">
          {item.evidence.facts
            .map((fact) => `${fact.label}: ${String(fact.value)}`)
            .join(" · ")}
          {item.evidence.facts.length > 0 ? " — " : ""}
          From {item.evidence.sources.join(" and ")}
        </p>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {item.path ? (
            <Btn size="sm" onClick={() => onOpenPage(item.path ?? "/")}>
              Open page
            </Btn>
          ) : null}
          {open ? (
            <>
              <Btn
                size="sm"
                variant="quiet"
                disabled={busy}
                icon={<CheckIcon aria-hidden />}
                onClick={() => onAct("done")}
              >
                Done
              </Btn>
              <Btn
                size="sm"
                variant="quiet"
                disabled={busy}
                icon={<ClockIcon aria-hidden />}
                onClick={() => onAct("snooze")}
              >
                Snooze a week
              </Btn>
              <Btn
                size="sm"
                variant="quiet"
                disabled={busy}
                icon={<XIcon aria-hidden />}
                onClick={() => onAct("dismiss")}
              >
                Dismiss
              </Btn>
            </>
          ) : reopenable ? (
            <Btn
              size="sm"
              variant="quiet"
              disabled={busy}
              onClick={() => onAct("reopen")}
            >
              Back to the inbox
            </Btn>
          ) : null}
        </div>
      </div>
    </li>
  );
}

function GhostList() {
  return (
    <ul className="m-0 list-none p-0" aria-busy aria-label="Loading">
      {[0, 1, 2].map((index) => (
        <li
          key={index}
          className="grid grid-cols-[var(--o-lead-ic)_minmax(0,1fr)] gap-x-(--o-lead-gap) px-(--o-pad) py-3 shadow-[inset_0_1px_0_var(--o-line)]"
        >
          <span />
          <span className="flex flex-col gap-2 py-1">
            <span className="o-ghost" style={{ width: "48%" }} />
            <span className="o-ghost" style={{ width: "72%" }} />
          </span>
        </li>
      ))}
    </ul>
  );
}

export function InboxPanel({
  projectId,
  onOpenPage,
}: {
  projectId: string;
  onOpenPage: (path: string) => void;
}) {
  const queryClient = useQueryClient();
  const query = useQuery(discoveryInboxOptions(projectId));
  const [tab, setTab] = useState<Tab>("open");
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
            onChange={setTab}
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
          {items.map((item) => (
            <Insight
              key={item.id}
              item={item}
              busy={act.isPending && act.variables?.id === item.id}
              onOpenPage={onOpenPage}
              onAct={(action) => {
                if (action === "dismiss") setDismissing(item);
                else act.mutate({ id: item.id, action });
              }}
            />
          ))}
        </ul>
      )}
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
