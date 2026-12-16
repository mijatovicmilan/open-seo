import { cssVars } from "@/client/components/optic";
import { ChoiceMenu } from "@/client/features/charts/ChoiceMenu";
import {
  CHANGE_CONFIDENCE_LABEL,
  describeChangeRead,
} from "@/shared/hubChangeRead";
import { shortDay, type DiscoveryPageData } from "./discoveryQueries";

// Seenly growth hub, Discovery (fork feature, see FORK-CHANGES.md): the
// page drawer's change read, in plain words (src/shared/hubChangeRead.ts),
// with its confidence as a coloured level.

type Changes = DiscoveryPageData["changes"];

const CONFIDENCE_COLOR = {
  high: "var(--o-good)",
  medium: "var(--o-warn)",
  low: "var(--o-ink-3)",
  none: "var(--o-ink-3)",
} as const;

export function ChangeReads({
  changes,
  change,
  onChange,
}: {
  changes: Changes;
  /** The change asked for; the menu shows it while its read loads. */
  change: string | null;
  onChange: (date: string) => void;
}) {
  const { dates, chosen, reads } = changes;
  const value =
    change && dates.some((entry) => entry.date === change)
      ? change
      : (chosen ?? dates[0]?.date ?? "");
  if (dates.length === 0) {
    return (
      <section className="o-disc-sec" aria-labelledby="disc-change">
        <div className="o-disc-sec-head">
          <h3 id="disc-change">What changed</h3>
        </div>
        <p className="o-disc-quiet">
          No release, error spike or Core Web Vitals change in 90 days.
        </p>
      </section>
    );
  }
  return (
    <section className="o-disc-sec" aria-labelledby="disc-change">
      <div className="o-disc-sec-head">
        <h3 id="disc-change">What changed</h3>
        <ChoiceMenu
          label="Change"
          value={value}
          onChange={onChange}
          options={dates.map((entry) => ({
            value: entry.date,
            label: `${shortDay(entry.date)}: ${entry.titles.join(", ")}`,
          }))}
        />
      </div>
      {reads.length === 0 ? (
        <p className="o-disc-quiet">
          Connect Search Console history or PostHog to read this change.
        </p>
      ) : (
        <ul className="o-disc-reads">
          {reads.map((entry) => {
            const confidence = entry.read.confidence;
            return (
              <li key={entry.metric}>
                <span className="o-disc-read-meta">
                  <i
                    className="o-dot"
                    style={cssVars({ "--c": CONFIDENCE_COLOR[confidence] })}
                  />
                  {entry.source} · {CHANGE_CONFIDENCE_LABEL[confidence]}
                </span>
                <span className="o-disc-read-text">
                  {describeChangeRead(entry.read, entry.metric)}
                </span>
                {entry.read.reasons.length > 0 ? (
                  <span className="o-disc-read-why">
                    {entry.read.reasons.join(" ")}
                  </span>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
