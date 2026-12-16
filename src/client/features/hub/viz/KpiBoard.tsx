// Seenly growth hub, charts (fork feature, see FORK-CHANGES.md): the top
// of a hub screen. One panel holds a row of KPI tiles divided by
// hairlines and, under them, the trend of the selected tile. A tile says
// only its name, its number, the change against the previous period and
// where the number comes from; the definition sits behind (i).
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
  /** Overrides the board's compare text for this tile. */
  compareText?: string;
  /** A small trend under the number, oldest first. */
  spark?: number[];
  /** What the number means, behind an (i). */
  info?: ReactNode;
  /** One line: source and freshness ("PostHog · 5 min ago"). */
  footer?: ReactNode;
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

function TileBody({
  tile,
  compareText,
  charted,
}: {
  tile: KpiTile;
  compareText: string;
  /** The tile can be picked for the chart: a small chart mark says so,
   *  so the tiles without one don't read as buttons. */
  charted: boolean;
}) {
  const state = tile.state ?? "ok";
  if (state === "loading") {
    return (
      <>
        <Ghost width={64} height={8} />
        <Ghost width={88} height={16} />
        <Ghost width={120} height={8} />
      </>
    );
  }
  const format = tile.format ?? fmtCount;
  return (
    <>
      <div className="o-viz-tile-label">
        <span>{tile.label}</span>
        {tile.info ? (
          <InfoTip label={`About ${tile.label}`}>{tile.info}</InfoTip>
        ) : null}
        {charted ? (
          <ChartLineIcon className="o-viz-tile-charted" aria-hidden />
        ) : null}
      </div>
      {state === "notConnected" || state === "noData" ? (
        <>
          <div className="o-viz-tile-value o-nil">–</div>
          <div className="o-viz-tile-msg">
            {state === "notConnected" && tile.cta ? (
              <Link to={tile.cta.href}>{tile.cta.label}</Link>
            ) : (
              (tile.reason ?? "No data yet")
            )}
          </div>
        </>
      ) : (
        <>
          <div
            className={cn("o-viz-tile-value", tile.value === null && "o-nil")}
          >
            {tile.value === null ? "–" : format(tile.value)}
          </div>
          <div className="o-viz-tile-change">
            {tile.delta ? <Delta delta={tile.delta} /> : null}
            <span>{tile.compareText ?? compareText}</span>
          </div>
          {tile.spark ? (
            <Sparkline
              points={tile.spark}
              color={tile.color}
              className="o-viz-tile-spark w-full"
            />
          ) : null}
        </>
      )}
      {tile.footer ? (
        <div className="o-viz-tile-foot">{tile.footer}</div>
      ) : null}
    </>
  );
}

/**
 * - `tiles`: 4 to 6, in reading order. Two per row on narrow panels.
 * - `compareText`: "vs previous 28 days", under every tile's change.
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
          const on = current?.id === tile.id;
          return (
            <li
              key={tile.id}
              className="o-viz-tile"
              data-on={on && canSelect ? "" : undefined}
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
              <TileBody
                tile={tile}
                compareText={compareText}
                charted={canSelect}
              />
            </li>
          );
        })}
      </ul>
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
      {children ? <div className="o-viz-board-extra">{children}</div> : null}
    </Panel>
  );
}
