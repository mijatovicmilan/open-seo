// Seenly growth hub, charts (fork feature, see FORK-CHANGES.md): the world
// map itself, loaded lazily through WorldMap.tsx. Equal Earth projection,
// Antarctica left out, countries shaded in five steps of --o-seq.
import { useMemo, useState } from "react";
import { geoEqualEarth, geoPath } from "d3-geo";
import { feature } from "topojson-client";
import topology from "world-atlas/countries-110m.json";
import { cssVars } from "@/client/components/optic";
import { countryLabel } from "./CountryList";
import { fmtCount } from "./format";
import { alpha2OfShape } from "./isoNumeric";

export type WorldMapProps = {
  rows: Array<{ code: string; value: number }>;
  format?: (value: number) => string;
  valueLabel?: string;
  onSelect?: (code: string) => void;
  selectedKey?: string | null;
};

const WIDTH = 800;
const HEIGHT = 400;
const STEPS = ["--o-seq-1", "--o-seq-2", "--o-seq-3", "--o-seq-4", "--o-seq-5"];

/** The shapes once, projected to an 800 × 400 box. */
function useShapes() {
  return useMemo(() => {
    // The JSON's "type" fields read as plain strings; the file is the
    // TopoJSON topology world-atlas documents.
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- see above
    const world = topology as unknown as Parameters<typeof feature>[0];
    const all = feature(world, world.objects.countries);
    const countries = ("features" in all ? all.features : [all])
      .map((shape) => ({
        ...shape,
        name: String(shape.properties?.name ?? ""),
      }))
      .filter((shape) => shape.name !== "Antarctica");
    const projection = geoEqualEarth().fitSize([WIDTH, HEIGHT], {
      type: "FeatureCollection",
      features: countries,
    });
    const path = geoPath(projection);
    return countries.map((shape, index) => ({
      key: `${shape.id ?? shape.name}-${index}`,
      code: alpha2OfShape(shape.id, shape.name),
      name: shape.name,
      d: path(shape) ?? "",
      centroid: path.centroid(shape),
    }));
  }, []);
}

export default function WorldMapChart({
  rows,
  format = fmtCount,
  valueLabel = "Visits",
  onSelect,
  selectedKey,
}: WorldMapProps) {
  const shapes = useShapes();
  const [hover, setHover] = useState<string | null>(null);
  const values = new Map(
    rows.map((row) => [row.code.toUpperCase(), row.value]),
  );
  const max = Math.max(0, ...rows.map((row) => row.value));
  const step = (value: number | undefined) => {
    if (value === undefined || value <= 0 || max <= 0)
      return "var(--o-seq-none)";
    const index = Math.min(4, Math.ceil((value / max) * 5) - 1);
    return `var(${STEPS[index]})`;
  };
  const hovered = shapes.find((shape) => shape.key === hover);
  const hoveredValue = hovered?.code ? values.get(hovered.code) : undefined;
  return (
    <div className="o-viz-map">
      <svg
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        role="img"
        aria-label={`World map of ${valueLabel.toLowerCase()} by country`}
        onMouseLeave={() => setHover(null)}
      >
        {shapes.map((shape) => (
          <path
            key={shape.key}
            d={shape.d}
            fill={step(shape.code ? values.get(shape.code) : undefined)}
            data-on={
              hover === shape.key || (selectedKey && selectedKey === shape.code)
                ? ""
                : undefined
            }
            style={onSelect && shape.code ? { cursor: "pointer" } : undefined}
            onMouseEnter={() => setHover(shape.key)}
            onClick={
              onSelect && shape.code
                ? () => onSelect(shape.code ?? "")
                : undefined
            }
          />
        ))}
      </svg>
      {hovered ? (
        <div
          className="o-viz-tip"
          style={{
            left: `${(hovered.centroid[0] / WIDTH) * 100}%`,
            top: `${(hovered.centroid[1] / HEIGHT) * 100}%`,
          }}
        >
          <div className="o-viz-tip-head">
            {hovered.code ? countryLabel(hovered.code) : hovered.name}
          </div>
          <div className="o-viz-tip-row">
            <span>{valueLabel}</span>
            <b>{hoveredValue === undefined ? "–" : format(hoveredValue)}</b>
          </div>
        </div>
      ) : null}
      {max > 0 ? (
        <div className="o-viz-map-legend" aria-hidden>
          <span>{format(0)}</span>
          <span>
            {STEPS.map((token) => (
              <i key={token} style={cssVars({ "--c": `var(${token})` })} />
            ))}
          </span>
          <span>{format(max)}</span>
        </div>
      ) : null}
    </div>
  );
}
