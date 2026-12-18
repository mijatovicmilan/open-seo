// Seenly growth hub, charts (fork feature, see FORK-CHANGES.md): the world
// map as a lazy part. Its code, d3-geo and the country shapes (about
// 100 KB) load when the map first renders. Until then a ghost
// of its size holds the place.
import { lazy, Suspense } from "react";
import type { WorldMapProps } from "./WorldMapChart";

const Chart = lazy(() => import("./WorldMapChart"));

/**
 * A choropleth by value in five steps of one hue (--o-seq-1..5), with a
 * tooltip and a low–high legend. Colour rates or shares (CTR, conversion,
 * share of visits) rather than raw counts where you can: raw counts only
 * redraw where people live.
 *
 * - `rows`: `code` (ISO-2) and `value`; countries without a row are grey.
 * - `format`: the tooltip's and legend's number format (fmtCount).
 * - `valueLabel`: what the number is, in the tooltip ("Visits").
 * - `onSelect`: click-to-filter by country code. `selectedKey` outlines that country.
 */
export function WorldMap(props: WorldMapProps) {
  return (
    <Suspense
      fallback={
        <div className="o-viz-map" aria-busy>
          <div className="o-viz-chart-ghost" style={{ aspectRatio: "2 / 1" }} />
        </div>
      }
    >
      <Chart {...props} />
    </Suspense>
  );
}
