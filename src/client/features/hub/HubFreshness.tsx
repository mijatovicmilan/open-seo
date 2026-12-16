import { formatRelativeTime } from "@/client/lib/relative-time";
import type { HubSource } from "./hubQueries";

// Seenly growth hub (fork feature, see FORK-CHANGES.md): how fresh a
// connector's data is: the last successful run, and the newest day, or
// that its last run failed.

export function freshnessText(source: HubSource): string {
  const parts: string[] = [];
  const failed = source.lastRun?.status === "error";
  if (source.lastSuccessAt) {
    parts.push(`Synced ${formatRelativeTime(source.lastSuccessAt)}`);
    if (failed) parts.push("last run failed");
  } else {
    parts.push(
      failed
        ? "Last run failed"
        : `Not synced yet · ${source.cadence.toLowerCase()}`,
    );
  }
  if (source.dataThrough) parts.push(`data through ${source.dataThrough}`);
  return parts.join(" · ");
}

/** One line under a screen's title or a source's name. */
export function HubFreshness({ sources }: { sources: HubSource[] }) {
  const connected = sources.filter((source) => source.connected);
  if (connected.length === 0) return null;
  return (
    <span className="text-xs leading-4 text-(--o-ink-2)">
      {connected
        .map((source) =>
          connected.length > 1
            ? `${source.label}: ${freshnessText(source)}`
            : freshnessText(source),
        )
        .join(" · ")}
    </span>
  );
}
