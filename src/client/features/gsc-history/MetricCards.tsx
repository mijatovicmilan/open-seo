import { ArrowDownIcon, ArrowUpIcon } from "@phosphor-icons/react";
import { cn } from "cn";
import { cssVars } from "@/client/components/optic";
import {
  METRICS,
  type MetricKey,
} from "@/client/features/gsc-history/searchSeries";
import type { Insights } from "@/client/features/gsc-history/types";

// Upstream's metric tiles (search-performance Performance): the styles are
// its `sp-tile` classes, so a parent carries `o-area-search-performance`.

// Fork addition (FORK-CHANGES.md): visits and signups from PostHog.
type Totals = Insights["totals"] &
  Partial<
    Record<"visits" | "signups" | "bingClicks" | "bingImpressions", number>
  >;

// On tiny numbers a percentage misleads (3 to 39 impressions is "+1200%"),
// so under 20 the change is shown as a plain difference. The arrow points
// up when the change is good: for position, when the number fell.
function change(
  key: MetricKey,
  current: number,
  previous: number,
): { text: string; improved: boolean } | null {
  if (key === "position") {
    if (previous <= 0 || current <= 0) return null;
    const diff = previous - current;
    return Math.abs(diff) < 0.05
      ? null
      : { text: Math.abs(diff).toFixed(1), improved: diff > 0 };
  }
  if (previous <= 0) return null;
  if (key !== "ctr" && previous < 20) {
    const diff = current - previous;
    return diff === 0
      ? null
      : { text: Math.abs(diff).toLocaleString("en-US"), improved: diff > 0 };
  }
  // A whole percentage, as the hub's screens round it (Flow, Overview).
  const pct = ((current - previous) / previous) * 100;
  const whole = Math.round(Math.abs(pct));
  return Math.abs(pct) < 0.05
    ? null
    : {
        text: whole < 1 ? "<1%" : `${whole.toLocaleString("en-US")}%`,
        improved: pct > 0,
      };
}

const KEYS: MetricKey[] = ["clicks", "impressions", "ctr", "position"];
const JOINED_KEYS: MetricKey[] = ["visits", "signups"];

/** Period totals that double as the chart's metric toggles, as in Search
 *  Console: each lit tile is a line on the chart, keyed in its colour.
 *  At least one stays lit. */
export function MetricCards({
  totals,
  prevTotals,
  selected,
  onChange,
  compareLabel,
  only,
  names,
  breakdown,
  compact = false,
}: {
  totals: Totals;
  prevTotals: Totals | null;
  selected: MetricKey[];
  onChange: (metrics: MetricKey[]) => void;
  compareLabel: string | null;
  // Fork addition (FORK-CHANGES.md): the Bing and combined views of Search
  // Insights leave some cards out, rename some, and split a total by engine.
  only?: MetricKey[];
  names?: Partial<Record<MetricKey, string>>;
  breakdown?: Partial<Record<MetricKey, string>>;
  /** The details panel's narrower version. */
  compact?: boolean;
}) {
  const all = totals.visits === undefined ? KEYS : [...KEYS, ...JOINED_KEYS];
  const keys = only ? all.filter((key) => only.includes(key)) : all;
  return (
    <div
      className={cn("sp-tiles", compact && "sp-compact")}
      role="group"
      aria-label="Metrics shown in the chart"
      style={cssVars({ "--n": String(keys.length) })}
    >
      {keys.map((key) => {
        const metric = METRICS[key];
        const name = names?.[key] ?? metric.name;
        const value = totals[key] ?? 0;
        const previous = prevTotals?.[key];
        const delta =
          previous !== undefined ? change(key, value, previous) : null;
        const active = selected.includes(key);
        const last = active && selected.length === 1;
        const empty =
          (key === "position" || key === "ctr") && totals.impressions === 0;
        return (
          <button
            key={key}
            type="button"
            className={cn("sp-tile", active && "o-thick o-cast")}
            aria-pressed={active}
            data-on={active ? "" : undefined}
            style={cssVars({ "--c": metric.color })}
            title={
              last
                ? "At least one metric stays on"
                : active
                  ? `Hide ${name} from the chart`
                  : `Show ${name} in the chart`
            }
            onClick={() => {
              if (last) return;
              onChange(
                active
                  ? selected.filter((item) => item !== key)
                  : [...selected, key],
              );
            }}
          >
            <span className="sp-tile-k">
              <i className="sp-key-box" aria-hidden />
              <span className="truncate">{name}</span>
            </span>
            <span className="sp-tile-v">
              {empty ? "–" : metric.format(value)}
            </span>
            <span className="sp-tile-d">
              {delta && previous !== undefined && !empty ? (
                <>
                  <span
                    className="sp-delta"
                    data-tone={delta.improved ? "good" : "bad"}
                    title={compareLabel ? `vs ${compareLabel}` : undefined}
                  >
                    {delta.improved ? (
                      <ArrowUpIcon aria-hidden />
                    ) : (
                      <ArrowDownIcon aria-hidden />
                    )}
                    {delta.text}
                  </span>
                  <span className="sp-tile-was">
                    vs {metric.format(previous)}
                  </span>
                </>
              ) : null}
            </span>
            {breakdown?.[key] ? (
              <span className="max-w-full truncate text-xs text-(--o-ink-3) tabular-nums">
                {breakdown[key]}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}
