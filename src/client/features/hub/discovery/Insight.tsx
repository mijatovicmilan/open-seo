import { useState } from "react";
import {
  ArrowCounterClockwiseIcon,
  CheckIcon,
  ClockIcon,
  DotsThreeIcon,
  XIcon,
} from "@phosphor-icons/react";
import { Btn, cssVars, fmtInt } from "@/client/components/optic";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/client/components/ui/dropdown-menu";
import type { DiscoveryFilter } from "@/types/schemas/hub-discovery";
import { SEVERITY_COLOR, type InboxItem } from "./discoveryQueries";

// Seenly growth hub, Discovery (fork feature, see FORK-CHANGES.md): one
// inbox insight as a card: severity dot, title, one line of why (the rest
// on request), the evidence in small print, the pages it names as links
// that open the page drawer, the next step as a button and Done, Snooze
// and Dismiss in a menu. Also the inbox's loading shape.

/** The page filter that lists a site-wide insight's pages. */
const KIND_FILTER: Partial<Record<InboxItem["kind"], DiscoveryFilter>> = {
  ai_unvisited: "ai_no_visits",
};

export type Action = "done" | "dismiss" | "snooze" | "reopen";

/** Insights shown before "Show more". */
export const FIRST = 3;
/** Page links shown before "+N more". */
const PAGE_LINKS = 3;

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

function ActionsMenu({
  item,
  busy,
  onAct,
}: {
  item: InboxItem;
  busy: boolean;
  onAct: (action: Action) => void;
}) {
  const open = item.state === "new" || item.state === "seen";
  const reopenable =
    item.state === "done" ||
    item.state === "dismissed" ||
    item.state === "snoozed" ||
    item.state === "expired";
  if (!open && !reopenable) return null;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        disabled={busy}
        render={
          <button
            type="button"
            className="o-btn o-btn-quiet o-sm o-icon-btn"
            aria-label={`Actions for "${item.title}"`}
          />
        }
      >
        <DotsThreeIcon aria-hidden />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-auto min-w-44">
        {open ? (
          <>
            <DropdownMenuItem onClick={() => onAct("done")}>
              <CheckIcon />
              Done
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => onAct("snooze")}>
              <ClockIcon />
              Snooze a week
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => onAct("dismiss")}>
              <XIcon />
              Dismiss…
            </DropdownMenuItem>
          </>
        ) : (
          <DropdownMenuItem onClick={() => onAct("reopen")}>
            <ArrowCounterClockwiseIcon />
            Back to the inbox
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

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
  const [more, setMore] = useState(false);
  const [allPages, setAllPages] = useState(false);
  const filter = KIND_FILTER[item.kind];
  const pages = item.evidence.pages ?? [];
  const links = allPages ? pages : pages.slice(0, PAGE_LINKS);
  const status =
    item.state === "seen"
      ? null
      : `${STATE_LABEL[item.state]}${
          item.state === "snoozed" && item.snoozedUntil
            ? ` until ${day(item.snoozedUntil)}`
            : ""
        }${
          item.state === "dismissed" && item.dismissReason
            ? `: ${item.dismissReason}`
            : ""
        }`;
  const facts = item.evidence.facts
    .map(
      (fact) =>
        `${fact.label}: ${typeof fact.value === "number" ? fmtInt(fact.value) : fact.value}`,
    )
    .join(" · ");
  return (
    <li className="o-disc-card">
      <span
        className="o-disc-sev"
        style={cssVars({ "--c": SEVERITY_COLOR[item.severity] ?? "" })}
      >
        <i aria-hidden />
      </span>
      <div className="min-w-0">
        <div className="o-disc-card-head">
          <h3>{item.title}</h3>
          {status ? (
            <span
              className="o-disc-card-state"
              data-new={item.state === "new" ? "" : undefined}
            >
              {status}
            </span>
          ) : null}
        </div>
        {item.body ? (
          <p className="o-disc-card-why" data-more={more ? "" : undefined}>
            {item.body}
          </p>
        ) : null}
        {more ? (
          <p className="o-disc-card-facts">
            {facts}
            {facts ? " · " : ""}
            From {item.evidence.sources.join(" and ")}
          </p>
        ) : null}
        {pages.length > 0 ? (
          <div className="o-disc-card-pages">
            {links.map((page) => (
              <button
                key={page.path}
                type="button"
                className="o-disc-page-link"
                title={`Open ${page.path}`}
                onClick={() => onOpenPage(page.path)}
              >
                {page.path}
              </button>
            ))}
            {pages.length > PAGE_LINKS ? (
              <button
                type="button"
                className="o-disc-card-more"
                onClick={() => setAllPages(!allPages)}
              >
                {allPages
                  ? "Fewer"
                  : `+${fmtInt(pages.length - PAGE_LINKS)} more`}
              </button>
            ) : null}
          </div>
        ) : null}
      </div>
      <div className="o-disc-card-acts">
        {item.body || facts ? (
          <Btn size="sm" variant="quiet" onClick={() => setMore(!more)}>
            {more ? "Less" : "Why"}
          </Btn>
        ) : null}
        {item.path ? (
          <Btn size="sm" onClick={() => onOpenPage(item.path ?? "/")}>
            Open page
          </Btn>
        ) : filter ? (
          <Btn size="sm" onClick={() => onShowFilter(filter)}>
            Show pages
          </Btn>
        ) : null}
        <ActionsMenu item={item} busy={busy} onAct={onAct} />
      </div>
    </li>
  );
}

/** The first insights' shape: title, a line of why and the page links. */
export function GhostList() {
  return (
    <ul className="m-0 list-none p-0" aria-busy aria-label="Loading">
      {Array.from({ length: FIRST }, (_, index) => (
        <li key={index} className="o-disc-card">
          <span />
          <span className="min-w-0">
            <span className="flex h-5 items-center">
              <span className="o-ghost" style={{ width: "44%" }} />
            </span>
            <span className="mt-0.5 flex h-5 items-center">
              <span className="o-ghost" style={{ width: "72%" }} />
            </span>
          </span>
          <span className="o-disc-card-acts">
            <span className="o-ghost" style={{ width: 88, height: 28 }} />
          </span>
        </li>
      ))}
    </ul>
  );
}
