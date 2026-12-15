import { ChartLineIcon } from "@phosphor-icons/react";
import { cssVars, fmtInt, SectionMessage } from "@/client/components/optic";
import { ChoiceMenu } from "@/client/features/charts/ChoiceMenu";
import { shortDay, type DiscoveryPageData } from "./discoveryQueries";

// Seenly growth hub, Discovery (fork feature, see FORK-CHANGES.md): the
// page drawer's change read, in plain words: the confidence as a level,
// and counts instead of a percent when the page had little before.

type Changes = DiscoveryPageData["changes"];
type Read = Changes["reads"][number];

const CONFIDENCE: Record<string, { label: string; color: string }> = {
  high: { label: "High confidence", color: "var(--o-good)" },
  medium: { label: "Medium confidence", color: "var(--o-warn)" },
  low: { label: "Low confidence", color: "var(--o-ink-3)" },
  none: { label: "Not enough data to judge", color: "var(--o-ink-3)" },
};

/** Below this many before the change, a percent misleads (2 to 15 is
 *  "+650%"), so the read gives the counts instead. */
const MIN_BASELINE = 20;

const signed = (change: number) =>
  `${change >= 0 ? "+" : "−"}${Math.round(Math.abs(change) * 100)}%`;

/** One sentence: what moved, against what. The confidence is its label. */
function describeRead({ metric, read }: Read): string {
  const main = read.windows.at(-1);
  if (!main || main.effect === null || main.page.change === null) {
    return `No read of ${metric} for this change.`;
  }
  const name = `${metric.charAt(0).toUpperCase()}${metric.slice(1)}`;
  if (main.page.totalBefore < MIN_BASELINE) {
    return `${name}: ${fmtInt(main.page.totalBefore)} in the ${main.days} days before, ${fmtInt(main.page.totalAfter)} in the ${main.daysAfter} days after. Too few before the change for a percent.`;
  }
  const controlsBefore = Math.round(main.controls.before * main.days);
  const against =
    read.controlCount > 0 &&
    main.controls.change !== null &&
    controlsBefore >= MIN_BASELINE
      ? `, while ${read.controlCount} comparable pages went ${signed(main.controls.change)}: ${signed(main.effect)} beyond them`
      : "";
  return `${name} went ${signed(main.page.change)} in the ${main.daysAfter} days after against the ${main.days} before${against}.`;
}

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
      <SectionMessage compact icon={ChartLineIcon} title="No change to read">
        Releases, error spikes and Core Web Vitals changes on this page or the
        whole site show up here, each read against comparable pages.
      </SectionMessage>
    );
  }
  return (
    <section className="px-6 pt-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="o-sub-title m-0">What changed</h3>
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
        <p className="mt-2 mb-0 text-[13px] text-(--o-ink-2)">
          Connect Search Console history or PostHog to read this change.
        </p>
      ) : (
        <ul className="m-0 mt-2 list-none space-y-2 p-0">
          {reads.map((entry) => {
            const confidence =
              CONFIDENCE[entry.read.confidence] ?? CONFIDENCE.none;
            return (
              <li key={entry.metric} className="text-[13px] leading-5">
                <span className="flex items-center gap-1.5 text-xs text-(--o-ink-3)">
                  <i
                    className="o-dot"
                    style={cssVars({ "--c": confidence?.color ?? "" })}
                  />
                  {entry.source} · {confidence?.label}
                </span>
                <span className="text-(--o-ink)">{describeRead(entry)}</span>
                {entry.read.reasons.length > 0 ? (
                  <span className="block text-xs text-(--o-ink-3)">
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
