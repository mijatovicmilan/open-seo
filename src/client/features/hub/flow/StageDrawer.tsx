import { useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { PlugsIcon, WarningCircleIcon, XIcon } from "@phosphor-icons/react";
import { btnClass, fmtInt, SectionMessage } from "@/client/components/optic";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetTitle,
} from "@/client/components/ui/sheet";
import type { FlowRange, FlowStepId } from "@/types/schemas/hub-flow";
import {
  discoveryPagesOptions,
  type DiscoveryRow,
} from "../discovery/discoveryQueries";
import { needHref } from "../hubQueries";
import { Delta } from "../viz/Delta";
import { RankList } from "../viz/RankList";
import type { Flow } from "./flowQueries";
import { pct, type ViewStep } from "./flowView";
import { STAGE_UNIT, UNIT_LABEL } from "./stageModel";
import { StepFacts, StepNumbers } from "./StepDetails";

// Seenly growth hub, Flow (fork feature, see FORK-CHANGES.md): one stage
// in a drawer. Its number and change, the share that moves on, what
// dropped (the site's pages that stopped at this stage, from Discovery's
// joined rows), every number behind it, and its sources, days and notes.

type Dropped = {
  title: string;
  valueHead: string;
  pick: (page: DiscoveryRow) => boolean;
  value: (page: DiscoveryRow) => number;
};

/** The pages that stopped at a stage, where the joins allow it. */
const DROPPED: Partial<Record<FlowStepId, Dropped>> = {
  found: {
    title: "Read by crawlers, not indexed",
    valueHead: "Crawls",
    pick: (page) =>
      page.inSitemap &&
      page.crawl.total > 0 &&
      page.google !== "indexed" &&
      !page.notMeantToRank,
    value: (page) => page.crawl.total,
  },
  indexed: {
    title: "Indexed, no search impressions",
    valueHead: "Crawls",
    // The pages the stage's share counts: sitemap pages Google indexed,
    // over the same search days, so the two numbers always agree.
    pick: (page) =>
      page.inSitemap &&
      page.google === "indexed" &&
      page.search.impressions === 0,
    value: (page) => page.crawl.total,
  },
  shown: {
    title: "Shown in search, no visits",
    valueHead: "Impressions",
    pick: (page) => page.search.impressions > 0 && page.visits.total === 0,
    value: (page) => page.search.impressions,
  },
  visited: {
    title: "Visited, no clicks",
    valueHead: "Visits",
    pick: (page) => page.visits.total > 0 && page.cta.clicksFirst === 0,
    value: (page) => page.visits.total,
  },
};

function DroppedPages({
  projectId,
  days,
  dropped,
}: {
  projectId: string;
  days: FlowRange;
  dropped: Dropped;
}) {
  const navigate = useNavigate();
  const query = useQuery(discoveryPagesOptions(projectId, days));
  const rows = (query.data?.pages ?? []).filter(dropped.pick).map((page) => ({
    key: page.path,
    label: page.path,
    value: dropped.value(page),
  }));
  return (
    <section className="o-flw-dr-sec">
      <h3 className="o-sub-title">
        {dropped.title}
        {query.data ? (
          <span className="o-count">{fmtInt(rows.length)}</span>
        ) : null}
      </h3>
      <RankList
        rows={rows}
        labelHead="Page"
        valueHead={dropped.valueHead}
        title={dropped.title}
        limit={6}
        loading={query.isPending}
        empty={
          query.isError
            ? "The pages could not be loaded."
            : "No page stopped here."
        }
        onSelect={(path) =>
          void navigate({
            to: "/p/$projectId/discovery",
            params: { projectId },
            search: { page: path, ...(days === 28 ? {} : { days }) },
          })
        }
      />
    </section>
  );
}

function Body({
  projectId,
  flow,
  step,
  days,
}: {
  projectId: string;
  flow: Flow;
  step: ViewStep;
  days: FlowRange;
}) {
  const { empty } = step;
  const next = step.toNext;
  const dropped =
    DROPPED[step.id] && !(step.id === "visited" && isFallback(flow))
      ? DROPPED[step.id]
      : undefined;
  return (
    <>
      {empty ? (
        <SectionMessage
          divider
          compact
          icon={empty.href ? PlugsIcon : WarningCircleIcon}
          title={empty.reason}
          actions={
            empty.href ? (
              <Link
                to={needHref(projectId, empty.href)}
                className={btnClass("primary", "sm")}
              >
                {empty.fix}
              </Link>
            ) : null
          }
        >
          {empty.href ? null : empty.fix}
        </SectionMessage>
      ) : (
        <div className="o-flw-dr-sum">
          <span className="o-flw-dr-v">
            <b>{step.value === null ? "—" : fmtInt(step.value)}</b>
            <span>{step.unit}</span>
          </span>
          <Delta
            delta={{
              current: step.value,
              previous: step.previous,
              better: "up",
              partial: step.partial,
            }}
          />
          {next && next.share !== null ? (
            <p className="o-flw-dr-next">
              → <b>{pct(next.share)}</b> {next.label}
              {next.previous !== null ? ` (${pct(next.previous)} before)` : ""}
            </p>
          ) : null}
        </div>
      )}
      {!empty && dropped ? (
        <DroppedPages projectId={projectId} days={days} dropped={dropped} />
      ) : null}
      {!empty && step.metrics.length > 0 ? (
        <section className="o-flw-dr-grid">
          <StepNumbers step={step} />
        </section>
      ) : null}
      <StepFacts step={step} flow={flow} />
    </>
  );
}

const isFallback = (flow: Flow) =>
  flow.steps.find((step) => step.id === "clicked")?.fallback ?? false;

export function StageDrawer({
  projectId,
  flow,
  steps,
  open,
  days,
  onClose,
}: {
  projectId: string;
  flow: Flow | undefined;
  steps: ViewStep[] | undefined;
  /** The open stage, or null when the drawer is closed. */
  open: FlowStepId | null;
  days: FlowRange;
  onClose: () => void;
}) {
  const focusRef = useRef<HTMLDivElement>(null);
  // The last stage stays in the drawer while it slides closed.
  const [last, setLast] = useState(open);
  if (open && open !== last) setLast(open);
  const shown = open ?? last;
  const index = steps?.findIndex((step) => step.id === shown) ?? -1;
  const step = steps?.[index];
  return (
    <Sheet
      open={open !== null && step !== undefined}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
    >
      <SheetContent
        showCloseButton={false}
        initialFocus={focusRef}
        className="o-area-search-performance sp-drawer o-thick"
      >
        <div ref={focusRef} tabIndex={-1} className="sp-drawer-focus" />
        {flow && step ? (
          <>
            <header className="sp-drawer-head">
              <div className="sp-drawer-nav">
                <SheetDescription className="sp-eyebrow">
                  Stage {index + 1} of 8 · {UNIT_LABEL[STAGE_UNIT[step.id]]}
                  {step.split ? "" : " · all channels"}
                </SheetDescription>
                <SheetClose
                  render={
                    <button
                      type="button"
                      className="o-btn o-btn-quiet o-sm o-icon-btn"
                      aria-label="Close"
                    />
                  }
                >
                  <XIcon aria-hidden />
                </SheetClose>
              </div>
              <SheetTitle className="sp-drawer-title">{step.label}</SheetTitle>
            </header>
            <div className="sp-drawer-body o-flw-dr">
              <Body
                key={step.id}
                projectId={projectId}
                flow={flow}
                step={step}
                days={days}
              />
            </div>
          </>
        ) : null}
      </SheetContent>
    </Sheet>
  );
}
