import type { ReactNode } from "react";
import { formatRelativeTime } from "@/client/lib/relative-time";
import { type ChipSource, ServiceIcon, toneOf } from "./ServiceIcon";

// Seenly growth hub (fork feature, see FORK-CHANGES.md): the line under
// every hub screen's title: the marks of the sources the screen reads,
// each opening how fresh it is (ServiceIcon), then a few words for all of
// them: how many are behind, or when the stalest one synced. A source
// that is behind or failing carries a dot. One line, even on a phone.

/** "2 behind", or "Synced 9 minutes ago" for the stalest one. */
function summary(sources: ChipSource[]): string {
  const now = Date.now();
  const behind = sources.filter((source) => {
    const tone = toneOf(source, now);
    return tone === "warn" || tone === "bad";
  }).length;
  if (behind > 0) return `${behind} behind`;
  const stalest = sources.reduce<string | null>(
    (oldest, source) =>
      source.lastSuccessAt && (!oldest || source.lastSuccessAt < oldest)
        ? source.lastSuccessAt
        : oldest,
    null,
  );
  return stalest ? `Synced ${formatRelativeTime(stalest)}` : "Waiting";
}

/** `sources` undefined while they load: a ghost holds the line. `period`
 *  goes before the marks (Flow's compared ranges). */
export function SourceChips({
  sources,
  period,
}: {
  sources: ChipSource[] | undefined;
  period?: ReactNode;
}) {
  if (!sources) {
    return (
      <span className="o-hubsrc-row" aria-hidden>
        {period ? <span className="o-hubsrc-period">{period}</span> : null}
        <span className="o-hubsrc-marks">
          <span className="o-ghost" style={{ width: 120, height: 12 }} />
        </span>
      </span>
    );
  }
  if (sources.length === 0 && !period) return null;
  return (
    <span className="o-hubsrc-row">
      {period ? <span className="o-hubsrc-period">{period}</span> : null}
      {sources.length > 0 ? (
        <span className="o-hubsrc-marks" aria-label="Data sources" role="group">
          {sources.map((source) => (
            <ServiceIcon key={source.id} sources={[source]} />
          ))}
          <span className="o-hubsrc-when">{summary(sources)}</span>
        </span>
      ) : null}
    </span>
  );
}
