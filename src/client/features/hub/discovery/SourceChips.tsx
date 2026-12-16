import { cssVars } from "@/client/components/optic";
import { formatRelativeTime } from "@/client/lib/relative-time";
import type { DiscoveryPagesData } from "./discoveryQueries";

// Seenly growth hub, Discovery (fork feature, see FORK-CHANGES.md): the
// line under the title. One small chip per source the table reads, its dot
// green when fresh, amber when it last synced over two days ago, red when
// its last run failed; the details are in its tooltip.

const STALE_MS = 2 * 86_400_000;

/** Short names; the full one is in the tooltip. */
const SHORT: Record<string, string> = {
  gsc_ai: "AI search",
  url_inspection: "Inspection",
  bing_index: "Bing",
  posthog_traffic: "PostHog",
  google_play: "Play",
};

type Source = DiscoveryPagesData["freshness"]["sources"][number];

function tone(source: Source, now: number) {
  if (source.failing) return "var(--o-bad)";
  if (!source.lastSuccessAt) return "var(--o-ink-3)";
  return now - Date.parse(source.lastSuccessAt) > STALE_MS
    ? "var(--o-warn)"
    : "var(--o-good)";
}

function detail(source: Source) {
  return [
    source.lastSuccessAt
      ? `Synced ${formatRelativeTime(source.lastSuccessAt)}`
      : "Not synced yet",
    source.dataThrough ? `data through ${source.dataThrough}` : null,
    source.failing ? "last run failed" : null,
  ]
    .filter(Boolean)
    .join(" · ");
}

export function SourceChips({
  data,
}: {
  data: DiscoveryPagesData | undefined;
}) {
  if (!data) {
    return (
      <span className="o-disc-srcs" aria-hidden>
        <span className="o-ghost" style={{ width: 280 }} />
      </span>
    );
  }
  const now = Date.now();
  return (
    <span className="o-disc-srcs">
      {data.freshness.sources.map((source) => (
        <span
          key={source.id}
          className="o-disc-src"
          style={cssVars({ "--c": tone(source, now) })}
          title={`${source.label}: ${detail(source)}`}
        >
          <i aria-hidden />
          {SHORT[source.id] ?? source.label}
        </span>
      ))}
    </span>
  );
}
