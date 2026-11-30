import { sort } from "remeda";
import { SegmentedToggle } from "@/client/components/SegmentedToggle";
import { Alert } from "@/client/components/ui/alert";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/client/components/ui/table";
import { InsightSection } from "@/client/features/gsc-history/SearchInsightsSections";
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
    <div role="group" aria-label="Search engine">
      <SegmentedToggle
        items={ENGINES.map((item) => ({ ...item, icon: null }))}
        value={value}
        onChange={onChange}
        showLabels
      />
    </div>
  );
}

function pathOf(url: string) {
  try {
    const parsed = new URL(url);
    return parsed.pathname + parsed.search;
  } catch {
    return url;
  }
}

function NumberCells({
  numbers,
  withCtr,
}: {
  numbers: BingTerm["bing"];
  withCtr?: boolean;
}) {
  const cell = "text-right tabular-nums";
  if (!numbers) {
    return (
      <>
        <TableCell className={`${cell} text-muted-foreground`}>—</TableCell>
        <TableCell className={`${cell} text-muted-foreground`}>—</TableCell>
        {withCtr ? (
          <TableCell className={`${cell} text-muted-foreground`}>—</TableCell>
        ) : null}
        <TableCell className={`${cell} text-muted-foreground`}>—</TableCell>
      </>
    );
  }
  return (
    <>
      <TableCell className={cell}>{formatCount(numbers.clicks)}</TableCell>
      <TableCell className={cell}>{formatCount(numbers.impressions)}</TableCell>
      {withCtr ? (
        <TableCell className={cell}>
          {numbers.impressions > 0
            ? formatCtr(numbers.clicks / numbers.impressions)
            : "—"}
        </TableCell>
      ) : null}
      <TableCell className={cell}>
        {numbers.position ? formatPosition(numbers.position) : "—"}
      </TableCell>
    </>
  );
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
  const label = kind === "query" ? "Query" : "Page";
  const shown =
    engine === "bing"
      ? sort(
          rows.filter((row) => row.bing),
          (a, b) =>
            (b.bing?.clicks ?? 0) - (a.bing?.clicks ?? 0) ||
            (b.bing?.impressions ?? 0) - (a.bing?.impressions ?? 0),
        )
      : rows;
  const title =
    engine === "bing"
      ? `Top ${kind === "query" ? "queries" : "pages"} on Bing`
      : `${kind === "query" ? "Queries" : "Pages"} on Google and Bing`;
  const why =
    engine === "bing"
      ? `The ${kind === "query" ? "queries" : "pages"} Bing reports for this period. Position is Bing's average over the impressions.`
      : `Each engine's top ${kind === "query" ? "queries" : "pages"} with both engines' numbers. One that does well on Google but not on Bing (or the other way round) is worth a look.`;
  const head = "text-right whitespace-nowrap";
  return (
    <InsightSection
      title={title}
      why={why}
      count={shown.length}
      empty={`Bing reported no ${kind === "query" ? "queries" : "pages"} in this period.`}
    >
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="w-full">{label}</TableHead>
            {engine === "all" ? (
              <>
                <TableHead className={head}>Google clicks</TableHead>
                <TableHead className={head}>Impr.</TableHead>
                <TableHead className={head}>Pos.</TableHead>
                <TableHead className={head}>Bing clicks</TableHead>
                <TableHead className={head}>Impr.</TableHead>
                <TableHead className={head}>Pos.</TableHead>
              </>
            ) : (
              <>
                <TableHead className={head}>Clicks</TableHead>
                <TableHead className={head}>Impr.</TableHead>
                <TableHead className={head}>CTR</TableHead>
                <TableHead className={head}>Pos.</TableHead>
              </>
            )}
          </TableRow>
        </TableHeader>
        <TableBody>
          {shown.map((row) => (
            <TableRow key={row.term}>
              <TableCell className="w-full max-w-0">
                <span title={row.term} className="block truncate">
                  {kind === "page" ? pathOf(row.term) : row.term}
                </span>
              </TableCell>
              {engine === "all" ? (
                <>
                  <NumberCells numbers={row.google} />
                  <NumberCells numbers={row.bing} />
                </>
              ) : (
                <NumberCells numbers={row.bing} withCtr />
              )}
            </TableRow>
          ))}
        </TableBody>
      </Table>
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
        <Alert variant="warning">Bing Webmaster Tools: {bing.syncError}</Alert>
      ) : null}
      {filtered ? (
        <p className="text-xs text-muted-foreground">
          Bing can&apos;t be split by page, query, page type, country or device;
          clear the filters to include Bing.
        </p>
      ) : null}
      <p className="text-xs text-muted-foreground">
        Bing: stored daily from Bing Webmaster Tools ({bing.siteUrl},{" "}
        {syncedText(bing.syncedAt)}).
      </p>
    </>
  );
}
