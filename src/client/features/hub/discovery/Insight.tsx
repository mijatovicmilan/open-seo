import {
  CaretRightIcon,
  CheckIcon,
  ClockIcon,
  XIcon,
} from "@phosphor-icons/react";
import { Btn, cssVars, fmtInt } from "@/client/components/optic";
import type { DiscoveryFilter } from "@/types/schemas/hub-discovery";
import { SEVERITY_COLOR, type InboxItem } from "./discoveryQueries";

// Seenly growth hub, Discovery (fork feature, see FORK-CHANGES.md): one
// inbox insight, and the inbox's loading shape. A site-wide insight lists
// its pages on request and opens the Discovery filter that holds them.

/** The page filter that lists a site-wide insight's pages. */
const KIND_FILTER: Partial<Record<InboxItem["kind"], DiscoveryFilter>> = {
  ai_unvisited: "ai_no_visits",
};

export type Action = "done" | "dismiss" | "snooze" | "reopen";

/** Insights shown before "Show more". */
export const FIRST = 3;

/** "Dec 22" in the reader's time zone. */
const day = (iso: string) =>
  new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" });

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

export function Insight({
  item,
  busy,
  onAct,
  onOpenPage,
  onShowFilter,
}: {
  item: InboxItem;
  busy: boolean;
  onAct: (action: Action) => void;
  onOpenPage: (path: string) => void;
  onShowFilter: (filter: DiscoveryFilter) => void;
}) {
  const filter = KIND_FILTER[item.kind];
  const pages = item.evidence.pages ?? [];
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
              {item.state === "snoozed" && item.snoozedUntil
                ? ` until ${day(item.snoozedUntil)}`
                : ""}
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
            .map(
              (fact) =>
                `${fact.label}: ${typeof fact.value === "number" ? fmtInt(fact.value) : fact.value}`,
            )
            .join(" · ")}
          {item.evidence.facts.length > 0 ? " — " : ""}
          From {item.evidence.sources.join(" and ")}
        </p>
        {pages.length > 0 ? (
          <details className="group mt-1 text-xs leading-4 text-(--o-ink-3)">
            <summary className="inline-flex cursor-pointer list-none items-center gap-1 [&::-webkit-details-marker]:hidden">
              <CaretRightIcon
                aria-hidden
                className="transition-transform group-open:rotate-90"
              />
              {pages.length === 1 ? "The page" : `The ${pages.length} pages`}
            </summary>
            <ul className="m-0 mt-1 list-none p-0">
              {pages.map((page) => (
                <li key={page.path} className="flex gap-2 py-0.5">
                  <button
                    type="button"
                    className="min-w-0 truncate text-left text-(--o-ink-2) hover:underline"
                    onClick={() => onOpenPage(page.path)}
                  >
                    {page.path}
                  </button>
                  <span className="o-tnum">{fmtInt(page.value)}</span>
                </li>
              ))}
            </ul>
          </details>
        ) : null}
        <div className="mt-2 flex flex-wrap gap-1.5">
          {item.path ? (
            <Btn size="sm" onClick={() => onOpenPage(item.path ?? "/")}>
              Open page
            </Btn>
          ) : filter ? (
            <Btn size="sm" onClick={() => onShowFilter(filter)}>
              Show in Discovery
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

/** The first insights' shape: title, a line of body, the evidence and the
 *  buttons, line for line. */
export function GhostList() {
  return (
    <ul className="m-0 list-none p-0" aria-busy aria-label="Loading">
      {Array.from({ length: FIRST }, (_, index) => (
        <li
          key={index}
          className="grid grid-cols-[var(--o-lead-ic)_minmax(0,1fr)] gap-x-(--o-lead-gap) px-(--o-pad) py-3 shadow-[inset_0_1px_0_var(--o-line)]"
        >
          <span />
          <span className="min-w-0">
            <span className="flex h-5 items-center">
              <span className="o-ghost" style={{ width: "44%" }} />
            </span>
            <span className="mt-0.5 flex h-5 items-center">
              <span className="o-ghost" style={{ width: "72%" }} />
            </span>
            <span className="mt-1 flex h-4 items-center">
              <span className="o-ghost" style={{ width: "56%" }} />
            </span>
            <span className="mt-2 flex gap-1.5">
              {[88, 64, 112].map((width) => (
                <span
                  key={width}
                  className="o-ghost"
                  style={{ width, height: 28 }}
                />
              ))}
            </span>
          </span>
        </li>
      ))}
    </ul>
  );
}
