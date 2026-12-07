import { sort } from "remeda";
import { WarningIcon } from "@phosphor-icons/react";
import { DataGrid, Seg, type GridColumn } from "@/client/components/optic";
import {
  InsightSection,
  KeyText,
  numberColumn,
  pathOf,
} from "@/client/features/gsc-history/SearchInsightsSections";
import {
  formatCount,
  formatCtr,
  formatPosition,
} from "@/client/features/search-performance/SearchPerformanceColumns";
import type {
  BingSearch,
  BingTerm,
  SearchEngine,
} from "@/client/features/bing/bingSearch";

// Fork addition (FORK-CHANGES.md): the engine switch, Bing's query and page
// tables, and where Bing's numbers come from, on Search Insights.

const ENGINES: Array<{ value: SearchEngine; label: string }> = [
  { value: "all", label: "All" },
  { value: "google", label: "Google" },
  { value: "bing", label: "Bing" },
];

export function EngineSwitch({
  value,
  onChange,
}: {
  value: SearchEngine;
  onChange: (engine: SearchEngine) => void;
}) {
  return (
    <Seg
      label="Search engine"
      options={ENGINES}
      value={value}
      onChange={onChange}
    />
  );
}

const nil = <span className="o-nil">–</span>;

type Numbers = BingTerm["bing"];

/** Clicks, impressions, (CTR,) position of one engine. */
function numberColumns(
  engine: string,
  numbers: (row: BingTerm) => Numbers,
  { withCtr = false, first = "Clicks" } = {},
): GridColumn<BingTerm>[] {
  const value =
    (format: (n: NonNullable<Numbers>) => string | null) => (row: BingTerm) => {
      const n = numbers(row);
      return (n && format(n)) ?? nil;
    };
  return [
    numberColumn(
      `${engine}-clicks`,
      first,
      first === "Clicks" ? "72px" : "104px",
      value((n) => formatCount(n.clicks)),
    ),
    numberColumn(
      `${engine}-impressions`,
      "Impr.",
      "80px",
      value((n) => formatCount(n.impressions)),
    ),
    ...(withCtr
      ? [
          numberColumn(
            `${engine}-ctr`,
            "CTR",
            "72px",
            value((n) =>
              n.impressions > 0 ? formatCtr(n.clicks / n.impressions) : null,
            ),
          ),
        ]
      : []),
    numberColumn(
      `${engine}-position`,
      "Pos.",
      "64px",
      value((n) => (n.position ? formatPosition(n.position) : null)),
    ),
  ];
}

/** One engine's top queries or pages ("bing"), or both engines' side by
 *  side ("all"). */
export function BingTermsSection({
  kind,
  rows,
  engine,
}: {
  kind: "query" | "page";
  rows: BingTerm[];
  engine: "all" | "bing";
}) {
  const shown =
    engine === "bing"
      ? sort(
          rows.filter((row) => row.bing),
          (a, b) =>
            (b.bing?.clicks ?? 0) - (a.bing?.clicks ?? 0) ||
            (b.bing?.impressions ?? 0) - (a.bing?.impressions ?? 0),
        )
      : rows;
  const nouns = kind === "query" ? "queries" : "pages";
  const title =
    engine === "bing"
      ? `Top ${nouns} on Bing`
      : `${kind === "query" ? "Queries" : "Pages"} on Google and Bing`;
  const why =
    engine === "bing"
      ? `The ${nouns} Bing reports for this period. Position is Bing's average over the impressions.`
      : `Each engine's top ${nouns} with both engines' numbers. One that does well on Google but not on Bing (or the other way round) is worth a look.`;
  const columns: GridColumn<BingTerm>[] = [
    {
      id: "term",
      header: kind === "query" ? "Query" : "Page",
      width: "minmax(160px, 1fr)",
      cell: (row) =>
        kind === "page" ? (
          <KeyText text={pathOf(row.term)} title={row.term} />
        ) : (
          <KeyText text={row.term} />
        ),
    },
    ...(engine === "all"
      ? [
          ...numberColumns("google", (row) => row.google, {
            first: "Google clicks",
          }),
          ...numberColumns("bing", (row) => row.bing, {
            first: "Bing clicks",
          }),
        ]
      : numberColumns("bing", (row) => row.bing, { withCtr: true })),
  ];
  return (
    <InsightSection
      title={title}
      why={why}
      count={shown.length}
      empty={`Bing reported no ${nouns} in this period.`}
    >
      <DataGrid
        label={title}
        columns={columns}
        rows={shown}
        getRowId={(row) => row.term}
      />
    </InsightSection>
  );
}

function syncedText(syncedAt: string | null) {
  if (!syncedAt) return "not synced yet";
  const hours = Math.floor((Date.now() - Date.parse(syncedAt)) / 3_600_000);
  return hours < 1 ? "synced within the hour" : `synced ${hours} h ago`;
}

/** Where Bing's numbers come from, and why they are missing when they are. */
export function BingSourceNote({
  bing,
  filtered,
}: {
  bing: BingSearch;
  filtered: boolean;
}) {
  return (
    <>
      {bing.syncError ? (
        <div className="o-notice mt-0!" role="status">
          <WarningIcon aria-hidden />
          <span>Bing Webmaster Tools: {bing.syncError}</span>
        </div>
      ) : null}
      {filtered ? (
        <p className="px-1 text-xs leading-[18px] text-(--o-ink-2)">
          Bing can&apos;t be split by page, query, page type, country or device;
          clear the filters to include Bing.
        </p>
      ) : null}
      <p className="px-1 text-xs leading-[18px] text-(--o-ink-2)">
        Bing: stored daily from Bing Webmaster Tools ({bing.siteUrl},{" "}
        {syncedText(bing.syncedAt)}).
      </p>
    </>
  );
}
