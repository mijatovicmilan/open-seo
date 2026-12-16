// Seenly growth hub, charts (fork feature, see FORK-CHANGES.md): a trend
// with no axes, for tiles and cards. Nothing with fewer than two points.
import { cn } from "cn";

/**
 * - `points`: the values, oldest first; nulls are skipped.
 * - `color`: a series token, e.g. "var(--o-chart-1)".
 * - `fill`: a faint area under the line.
 * - `className`: sizes it (the default is 128 × 40).
 */
export function Sparkline({
  points,
  color = "var(--o-chart-1)",
  fill = false,
  className,
}: {
  points: Array<number | null>;
  color?: string;
  fill?: boolean;
  className?: string;
}) {
  const values = points.filter((point): point is number => point !== null);
  if (values.length < 2) return null;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const coords = values.map((value, index) => ({
    x: (index / (values.length - 1)) * 96 + 2,
    y: 30 - ((value - min) / span) * 26,
  }));
  const line = coords.map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`);
  return (
    <svg
      viewBox="0 0 100 32"
      preserveAspectRatio="none"
      className={cn("h-10 w-32 shrink-0 overflow-visible", className)}
      aria-hidden
    >
      {fill ? (
        <polygon
          points={`2,32 ${line.join(" ")} 98,32`}
          fill={color}
          fillOpacity={0.14}
        />
      ) : null}
      <polyline
        points={line.join(" ")}
        fill="none"
        stroke={color}
        strokeWidth={2}
        strokeLinejoin="round"
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}
