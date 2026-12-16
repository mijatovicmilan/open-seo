import { cssVars, fmtInt } from "@/client/components/optic";
import type { DiscoveryRow } from "./discoveryQueries";

// Seenly growth hub, Discovery (fork feature, see FORK-CHANGES.md): the
// cells the pages table and the page drawer share.

const nil = <span className="o-nil">–</span>;

export const VISIT_PARTS = [
  { key: "ai", label: "AI assistants", color: "var(--chart-1)" },
  { key: "google", label: "Google", color: "var(--chart-2)" },
  { key: "bing", label: "Bing", color: "var(--chart-4)" },
  { key: "direct", label: "Direct", color: "var(--chart-3)" },
  {
    key: "other",
    label: "Other",
    color: "color-mix(in oklab, var(--o-ink-3) 55%, transparent)",
  },
] as const;

export const NOT_MEANT: Record<
  NonNullable<DiscoveryRow["notMeantToRank"]>,
  string
> = {
  noindex: "Has noindex",
  redirect: "Redirects",
  canonical: "Canonical elsewhere",
  utility: "Utility page",
};

const BING_LABEL: Record<DiscoveryRow["bing"], string> = {
  indexed: "Indexed",
  crawled: "Crawled, no proof",
  unknown: "Unknown",
};

export function State({
  color,
  label,
  title,
}: {
  color: string;
  label: string;
  title?: string;
}) {
  return (
    <span className="o-tag max-w-full" title={title ?? label}>
      <i className="o-dot" style={cssVars({ "--c": color })} />
      <span className="truncate">{label}</span>
    </span>
  );
}

export function GoogleState({ row }: { row: DiscoveryRow }) {
  if (row.notMeantToRank) {
    return (
      <State color="var(--o-ink-3)" label={NOT_MEANT[row.notMeantToRank]} />
    );
  }
  if (row.google === "indexed") {
    return <State color="var(--o-good)" label="Indexed" />;
  }
  if (row.google === "not_indexed") {
    return (
      <State
        color="var(--o-bad)"
        label={row.googleReason?.label ?? "Not indexed"}
        title={row.googleReason?.fix}
      />
    );
  }
  return <State color="var(--o-ink-3)" label="Not checked yet" />;
}

export function BingState({ row }: { row: DiscoveryRow }) {
  const color =
    row.bing === "indexed"
      ? "var(--o-good)"
      : row.bing === "crawled"
        ? "var(--o-warn)"
        : "var(--o-ink-3)";
  return <State color={color} label={BING_LABEL[row.bing]} />;
}

export function VisitsCell({ row }: { row: DiscoveryRow }) {
  if (row.visits.total === 0) return nil;
  const title = VISIT_PARTS.filter((part) => row.visits[part.key] > 0)
    .map((part) => `${part.label} ${fmtInt(row.visits[part.key])}`)
    .join(" · ");
  return (
    <span className="flex w-full items-center justify-end gap-2" title={title}>
      <span className="flex h-1.5 w-12 overflow-hidden rounded-full bg-(--o-slab-edge)">
        {VISIT_PARTS.map((part) =>
          row.visits[part.key] > 0 ? (
            <span
              key={part.key}
              style={{
                width: `${(row.visits[part.key] / row.visits.total) * 100}%`,
                background: part.color,
              }}
            />
          ) : null,
        )}
      </span>
      <span className="o-tnum">{fmtInt(row.visits.total)}</span>
    </span>
  );
}

export function CrawlCell({ row }: { row: DiscoveryRow }) {
  if (row.crawl.total === 0) return nil;
  const title = row.crawl.bots
    .map(
      (bot) =>
        `${bot.bot} ${fmtInt(bot.requests)}${bot.bad ? ` (${fmtInt(bot.bad)} errors)` : ""}`,
    )
    .join(" · ");
  return (
    <span className="flex w-full items-center justify-end gap-2" title={title}>
      {row.crawl.errors > 0 ? (
        <span className="text-xs text-(--o-bad)">
          {fmtInt(row.crawl.errors)} err
        </span>
      ) : null}
      <span className="o-tnum">
        {fmtInt(row.crawl.total)}
        {row.crawl.ai > 0 ? (
          <span className="text-(--o-ink-3)"> · {fmtInt(row.crawl.ai)} AI</span>
        ) : null}
      </span>
    </span>
  );
}
