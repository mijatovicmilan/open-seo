import { useState } from "react";
import { ArrowSquareOutIcon, FlagIcon } from "@phosphor-icons/react";
import { safeHttpUrl } from "@/shared/safe-url";
import {
  cssVars,
  DataGrid,
  fmtInt,
  Pager,
  Panel,
  PanelHead,
  SectionMessage,
  type GridColumn,
} from "@/client/components/optic";
import { kindLabel, SEVERITY_COLOR } from "./annotations";
import {
  shortDay,
  type QualityAnnotation,
  type QualityScope,
} from "./qualityQueries";

// Seenly growth hub, area F (Quality): every annotation of the last six
// months, newest first: releases, new errors, error spikes, Core Web
// Vitals changes, and whatever other sources mark. When the site has a
// mobile app, only the scope the Errors switch picked.

const PAGE_SIZE = 15;

const COLUMNS: GridColumn<QualityAnnotation>[] = [
  {
    id: "date",
    header: "Date",
    width: "88px",
    cell: (note) => <span className="o-tnum">{shortDay(note.date)}</span>,
  },
  {
    id: "kind",
    header: "Kind",
    width: "128px",
    hideBelow: 560,
    cell: (note) => (
      <span
        className="o-band-word"
        style={cssVars({
          "--c": SEVERITY_COLOR[note.severity] ?? "var(--o-ink-3)",
        })}
      >
        {kindLabel(note)}
      </span>
    ),
  },
  {
    id: "title",
    header: "What happened",
    width: "minmax(180px, 1fr)",
    cell: (note) => (
      <span className="flex min-w-0 flex-col">
        <span className="truncate" title={note.title}>
          {note.title}
        </span>
        {note.detail ? (
          <span className="truncate text-xs text-(--o-ink-3)">
            {note.detail}
          </span>
        ) : null}
      </span>
    ),
  },
  {
    id: "path",
    header: "Page",
    width: "minmax(80px, 180px)",
    hideBelow: 720,
    cell: (note) => {
      const where = note.scope === "app" ? "Mobile app" : "Whole site";
      return (
        <span className="truncate" title={note.path ?? where}>
          {note.path ?? <span className="text-(--o-ink-3)">{where}</span>}
        </span>
      );
    },
  },
];

export function TimelinePanel({
  annotations,
  scope,
}: {
  annotations: QualityAnnotation[];
  /** Set when the screen switches between the site and the mobile app. */
  scope?: QualityScope;
}) {
  const [page, setPage] = useState(1);
  const pageCount = Math.max(1, Math.ceil(annotations.length / PAGE_SIZE));
  const current = Math.min(page, pageCount);
  const shown = annotations.slice(
    (current - 1) * PAGE_SIZE,
    current * PAGE_SIZE,
  );

  return (
    <Panel labelledBy="q-timeline">
      <PanelHead id="q-timeline" title="Timeline">
        {scope ? (
          <span className="o-hint">
            {scope === "app" ? "Mobile app" : "Site"}
          </span>
        ) : null}
      </PanelHead>
      {annotations.length === 0 ? (
        <SectionMessage icon={FlagIcon} divider title="Nothing marked yet">
          Releases, new errors, error spikes and Core Web Vitals changes are
          listed here as they happen, and marked on the charts.
        </SectionMessage>
      ) : (
        <>
          <DataGrid
            label="Timeline"
            columns={COLUMNS}
            rows={shown}
            getRowId={(note) => note.id}
            actionsVisible
            actionsWidth="48px"
            rowActions={(note) => {
              const url = safeHttpUrl(note.url);
              return url ? (
                <a
                  href={url}
                  target="_blank"
                  rel="noreferrer"
                  className="o-btn o-btn-quiet o-sm o-icon-btn"
                  aria-label={`Open ${note.title}`}
                >
                  <ArrowSquareOutIcon aria-hidden />
                </a>
              ) : null;
            }}
          />
          <footer className="o-res-foot">
            <span className="o-tnum">
              {fmtInt(annotations.length)}{" "}
              {annotations.length === 1 ? "mark" : "marks"} in six months
            </span>
            <Pager page={current} pageCount={pageCount} onPage={setPage} />
          </footer>
        </>
      )}
    </Panel>
  );
}
