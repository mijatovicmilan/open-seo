import { ChartLineIcon } from "@phosphor-icons/react";
import { cssVars, SectionMessage } from "@/client/components/optic";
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
            const confidence = entry.read.confidence;
            return (
              <li key={entry.metric} className="text-[13px] leading-5">
                <span className="flex items-center gap-1.5 text-xs text-(--o-ink-3)">
                  <i
                    className="o-dot"
                    style={cssVars({ "--c": CONFIDENCE_COLOR[confidence] })}
                  />
                  {entry.source} · {CHANGE_CONFIDENCE_LABEL[confidence]}
                </span>
                <span className="text-(--o-ink)">
                  {describeChangeRead(entry.read, entry.metric)}
                </span>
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
