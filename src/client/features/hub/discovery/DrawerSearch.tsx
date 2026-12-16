import { useState } from "react";
import { fmtInt, Seg } from "@/client/components/optic";
import { Delta } from "../viz/Delta";
import { TrendChart } from "../viz/TrendChart";
import type { DiscoveryPageData } from "./discoveryQueries";

// Seenly growth hub, Discovery (fork feature, see FORK-CHANGES.md): the
// page's Google search in the drawer: clicks or impressions per day
// against the period before (grey), Search Console's unsettled last days
// dashed, and the page's and the site's releases and notes as markers.

type Metric = "clicks" | "impressions";
const LABEL: Record<Metric, string> = {
  clicks: "Clicks",
  impressions: "Impressions",
};

export function DrawerSearch({
  data,
  days,
}: {
  data: DiscoveryPageData;
  days: number;
}) {
  const series = data.search.days;
  const total = (metric: Metric) =>
    series.reduce((sum, day) => sum + day[metric], 0);
  const before = (metric: Metric) =>
    series.reduce((sum, day) => sum + day.previous[metric], 0);
  // Open on clicks when there are any, else on impressions.
  const [metric, setMetric] = useState<Metric>(
    total("clicks") > 0 ? "clicks" : "impressions",
  );
  if (!data.sources.search) return null;
  const through = data.search.through;
  const first = series[0]?.date ?? "";
  const last = series.at(-1)?.date ?? "";
  const annotations = data.annotations.filter(
    (note) => note.date >= first && note.date <= last,
  );
  if (total("impressions") + before("impressions") === 0) {
    return (
      <section className="o-disc-sec" aria-labelledby="disc-search">
        <div className="o-disc-sec-head">
          <h3 id="disc-search">Google search</h3>
        </div>
        <p className="o-disc-quiet">
          Not shown in Google in the last {days} days or the {days} before.
        </p>
      </section>
    );
  }
  return (
    <section className="o-disc-sec" aria-labelledby="disc-search">
      <div className="o-disc-sec-head">
        <h3 id="disc-search">Google search</h3>
        <Seg<Metric>
          size="sm"
          label="Metric"
          value={metric}
          onChange={setMetric}
          options={(["clicks", "impressions"] as const).map((value) => ({
            value,
            label: LABEL[value],
          }))}
        />
      </div>
      <div className="o-disc-stats">
        {(["clicks", "impressions"] as const).map((key) => (
          <div key={key}>
            <span>{LABEL[key]}</span>
            <strong className="o-tnum">{fmtInt(total(key))}</strong>
            <Delta
              delta={{
                current: total(key),
                previous: before(key),
                better: "up",
              }}
            />
          </div>
        ))}
      </div>
      <TrendChart
        height={150}
        label={`${LABEL[metric]} by day`}
        points={series.map((day) => ({
          date: day.date,
          values: { v: day[metric] },
          previous: day.previous[metric],
          partial: through ? day.date > through : false,
        }))}
        series={[
          {
            key: "v",
            label: LABEL[metric],
            color: "var(--o-chart-1)",
          },
        ]}
        previousLabel={`Previous ${days} days`}
        annotations={annotations}
      />
    </section>
  );
}
