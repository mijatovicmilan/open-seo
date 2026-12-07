import { useQuery } from "@tanstack/react-query";
import { Note } from "@/client/features/settings/optic/layout";
import { getStandardErrorMessage } from "@/client/lib/error-messages";
import { LEGEND } from "@/client/features/posthog/posthogUi";
import { getBingDataSummary } from "@/serverFunctions/bing";

// Fork addition (FORK-CHANGES.md): what Bing Webmaster Tools holds for the
// connected site, read live from Bing: how far back each report goes and
// how often it has a row.

function describeSpan(span: {
  dates: number;
  first: string | null;
  last: string | null;
  stepDays: number | null;
}) {
  if (!span.first || !span.last) return "no data yet";
  const cadence =
    span.stepDays === null
      ? ""
      : span.stepDays === 1
        ? ", daily"
        : `, every ${span.stepDays} days`;
  return `${span.first} to ${span.last} (${span.dates} ${span.dates === 1 ? "date" : "dates"}${cadence})`;
}

export function BingDataSummary({ projectId }: { projectId: string }) {
  const summaryQuery = useQuery({
    queryKey: ["bingDataSummary", projectId],
    queryFn: () => getBingDataSummary({ data: { projectId } }),
    staleTime: 10 * 60_000,
  });
  const result = summaryQuery.data;
  const numbers = new Intl.NumberFormat();

  return (
    <section aria-label="Data in Bing">
      <h3 className={LEGEND}>What Bing has</h3>
      {summaryQuery.isPending ? (
        <div
          role="status"
          aria-label="Reading Bing"
          className="o-ws-gcard-wait"
        >
          <span className="o-ghost" style={{ width: "80%" }} />
          <span className="o-ghost" style={{ width: "60%" }} />
        </div>
      ) : summaryQuery.isError ? (
        <Note tone="bad">{getStandardErrorMessage(summaryQuery.error)}</Note>
      ) : result && !result.ok ? (
        <Note tone="bad">{result.message}</Note>
      ) : result?.ok ? (
        <dl className="grid min-w-0 gap-x-6 gap-y-2 sm:grid-cols-[auto_1fr]">
          <dt className="text-(--o-ink-2)">Site traffic</dt>
          <dd>
            {describeSpan(result.value.traffic)}
            {result.value.traffic.first ? (
              <span className="text-(--o-ink-2)">
                {" "}
                · {numbers.format(result.value.traffic.clicks)} clicks,{" "}
                {numbers.format(result.value.traffic.impressions)} impressions
              </span>
            ) : null}
          </dd>
          <dt className="text-(--o-ink-2)">Top queries</dt>
          <dd>
            {describeSpan(result.value.queries)}
            <span className="text-(--o-ink-2)">
              {" "}
              · {numbers.format(result.value.queries.distinct)} queries
            </span>
          </dd>
          <dt className="text-(--o-ink-2)">Top pages</dt>
          <dd>
            {describeSpan(result.value.pages)}
            <span className="text-(--o-ink-2)">
              {" "}
              · {numbers.format(result.value.pages.distinct)} pages
            </span>
          </dd>
        </dl>
      ) : null}
    </section>
  );
}
