// Seenly growth hub, charts (fork feature, see FORK-CHANGES.md): the top
// of a hub screen. One panel holds a row of KPI tiles divided by
// hairlines and, under them, the trend of the selected tile. A tile is
// two lines: its name with where the number comes from (a source mark
// whose note says how fresh it is), then the number with its change or a
// few words of context; the definition sits behind (i).
import { type ReactNode, useState } from "react";
import { Link } from "@tanstack/react-router";
import { ChartLineIcon } from "@phosphor-icons/react";
import { cn } from "cn";
import { cssVars, Panel } from "@/client/components/optic";
import { Ghost, InfoTip } from "@/client/features/dashboard/parts";
import { Delta, type DeltaInput } from "./Delta";
import { fmtCount } from "./format";
import { Sparkline } from "./Sparkline";
import { TrendChart, type TrendChartProps } from "./TrendChart";

export type KpiTile = {
  id: string;
  /** A few words: "Visitors", "Search clicks". */
  label: string;
  /** The number; null when there is none (shown as "–"). */
  value: number | null;
  /** Default fmtCount (9,812 · 12.3K). */
  format?: (value: number) => string;
  /** The change against the previous period. */
  delta?: DeltaInput;
  /** A change the shared Delta can't word (a rate's points), in its
   *  place. */
  change?: ReactNode;
  /** After the change, or after the number when there is none: overrides
   *  the board's compare text ("of 52 in sitemap", "9% of visits"). */
  compareText?: string;
  /** A small trend under the number, oldest first. When any tile has one
   *  (a loading tile may say [] for it), every tile holds its row. */
  spark?: number[];
  /** What the number means, behind an (i). */
  info?: ReactNode;
  /** Where the number comes from: the hub's source marks, at the end of
   *  the name's line; their notes say how fresh they are. */
  source?: ReactNode;
  /** "ok" (default), "loading", "notConnected" or "noData". */
  state?: "ok" | "loading" | "notConnected" | "noData";
  /** notConnected: the one link that fixes it. */
  cta?: { label: string; href: string };
  /** noData: why, in a few words ("No signups yet"). */
  reason?: string;
  /** The chart drawn when this tile is selected; a tile without one
   *  cannot be selected. Height and colours come from the board. */
  trend?: Omit<TrendChartProps, "height">;
  /** The tile's series colour, for its sparkline. */
  color?: string;
};

/** A tile's content, for an `li.o-viz-tile` (KpiBoard's, or a board with
 *  its own chart). `charted`: the tile can be picked for the chart, and a
 *  small chart mark says so, so the tiles without one don't read as
 *  buttons. */
export function KpiTileBody({
  tile,
  compareText,
  charted = false,
  sparkRow = false,
}: {
  tile: KpiTile;
  compareText: string;
  charted?: boolean;
  /** Other tiles have sparklines: hold the row, so every tile is as tall
   *  as theirs whichever wraps beside which. */
  sparkRow?: boolean;
}) {
  const state = tile.state ?? "ok";
  if (state === "loading") {
    // The loaded tile's lines at their heights, so nothing moves.
    return (
      <>
        <div className="o-viz-tile-label">
          <Ghost width={64} height={8} />
        </div>
        <div className="o-viz-tile-line">
          <span className="o-viz-tile-value">
            <Ghost width={56} height={16} />
          </span>
          <span className="o-viz-tile-meta">
            <Ghost width={40} height={8} />
          </span>
        </div>
        {sparkRow ? <div className="o-viz-tile-spark" /> : null}
      </>
    );
  }
  const format = tile.format ?? fmtCount;
  const empty = state === "notConnected" || state === "noData";
  // The board's own compare text ("vs prior 28d") is the change's tooltip,
  // so the value and its change share one line; a tile's own text ("of 52
  // in sitemap") stays on the tile.
  return (
    <>
      <div className="o-viz-tile-label">
        <span title={tile.label}>{tile.label}</span>
        {tile.info ? (
          <InfoTip label={`About ${tile.label}`}>{tile.info}</InfoTip>
        ) : null}
        {tile.source || charted ? (
          <span className="o-viz-tile-end">
            {tile.source}
            {charted ? (
              <ChartLineIcon className="o-viz-tile-charted" aria-hidden />
            ) : null}
          </span>
        ) : null}
      </div>
      <div className="o-viz-tile-line">
        {empty ? (
          <span className="o-viz-tile-msg">
            {state === "notConnected" && tile.cta ? (
              <Link to={tile.cta.href}>{tile.cta.label}</Link>
            ) : (
              (tile.reason ?? "No data yet")
            )}
          </span>
        ) : (
          <>
            <span
              className={cn("o-viz-tile-value", tile.value === null && "o-nil")}
            >
              {tile.value === null ? "–" : format(tile.value)}
            </span>
            {tile.change || tile.delta ? (
              <span className="o-viz-tile-meta" title={compareText}>
                {tile.change ??
                  (tile.delta ? <Delta delta={tile.delta} /> : null)}
              </span>
            ) : null}
            {tile.compareText ? (
              <span className="o-viz-tile-cmp" title={tile.compareText}>
                {tile.compareText}
              </span>
            ) : null}
          </>
        )}
      </div>
      {tile.spark && !empty ? (
        <Sparkline
          points={tile.spark}
          fill
          color={tile.color}
          className="o-viz-tile-spark w-full"
        />
      ) : sparkRow ? (
        <div className="o-viz-tile-spark" />
      ) : null}
    </>
  );
}

/**
 * - `tiles`: 4 to 6, in reading order. Two per row on narrow panels.
 * - `compareText`: the comparison period for each change.
 * - `selected` / `onSelect`: control the selected tile; without them the
 *   board keeps its own choice, starting at the first tile with a trend.
 * - `chartHeight`: the trend's height (260).
 * - `children`: extra content under the chart (a footnote, a table).
 */
export function KpiBoard({
  tiles,
  compareText,
  selected,
  onSelect,
  chartHeight = 260,
  label = "Key numbers",
  children,
}: {
  tiles: KpiTile[];
  compareText: string;
  selected?: string;
  onSelect?: (id: string) => void;
  chartHeight?: number;
  /** Accessible name of the panel. */
  label?: string;
  children?: ReactNode;
}) {
  const [own, setOwn] = useState<string | undefined>(undefined);
  const selectable = tiles.filter(
    (tile) => tile.trend && (tile.state ?? "ok") === "ok",
  );
  const current =
    selectable.find((tile) => tile.id === (selected ?? own)) ?? selectable[0];
  const choose = (id: string) => {
    setOwn(id);
    onSelect?.(id);
  };
  const loading = tiles.some((tile) => tile.state === "loading");
  const sparkRow = tiles.some((tile) => tile.spark);
  return (
    <Panel className="o-viz-board" as="section">
      <h2 className="o-sr">{label}</h2>
      <ul
        className="o-viz-tiles"
        data-n={tiles.length}
        style={cssVars({ "--n": String(tiles.length) })}
      >
        {tiles.map((tile) => {
          const canSelect = selectable.includes(tile) && selectable.length > 1;
          // A chart mark tells the tiles that draw the chart from those
          // that don't; not needed when every tile does, or when the
          // tile's sparkline already says it.
          const marked =
            canSelect && selectable.length < tiles.length && !tile.spark;
          const on = current?.id === tile.id;
          return (
            <li
              key={tile.id}
              className="o-viz-tile"
              data-on={on && canSelect ? "" : undefined}
              style={
                tile.color ? cssVars({ "--tile-color": tile.color }) : undefined
              }
            >
              {canSelect ? (
                <button
                  type="button"
                  className="o-viz-tile-hit"
                  aria-pressed={on}
                  aria-label={`Show ${tile.label} on the chart`}
                  onClick={() => choose(tile.id)}
                />
              ) : null}
              <KpiTileBody
                tile={tile}
                compareText={compareText}
                charted={marked}
                sparkRow={sparkRow}
              />
            </li>
          );
        })}
      </ul>
      {loading || current ? (
        <div className="o-viz-board-chart">
          <TrendChart
            series={[]}
            points={[]}
            {...current?.trend}
            loading={loading && !current ? true : current?.trend?.loading}
            height={chartHeight}
            label={current ? `${current.label} by day` : "Trend chart"}
          />
        </div>
      ) : null}
      {children ? <div className="o-viz-board-extra">{children}</div> : null}
    </Panel>
  );
}
