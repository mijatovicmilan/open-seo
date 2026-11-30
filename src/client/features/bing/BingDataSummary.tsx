import { useQuery } from "@tanstack/react-query";
import { Skeleton } from "@/client/components/ui/skeleton";
import { getStandardErrorMessage } from "@/client/lib/error-messages";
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
    <section className="space-y-2" aria-label="Data in Bing">
      <h3 className="text-sm font-medium">What Bing has</h3>
      {summaryQuery.isPending ? (
        <Skeleton className="h-16 w-full max-w-md" />
      ) : summaryQuery.isError ? (
        <p role="alert" className="text-sm text-destructive">
          {getStandardErrorMessage(summaryQuery.error)}
        </p>
      ) : result && !result.ok ? (
        <p role="alert" className="text-sm text-destructive">
          {result.message}
        </p>
      ) : result?.ok ? (
        <dl className="grid min-w-0 gap-x-6 gap-y-2 text-sm sm:grid-cols-[auto_1fr]">
          <dt className="text-muted-foreground">Site traffic</dt>
          <dd>
            {describeSpan(result.value.traffic)}
            {result.value.traffic.first ? (
              <span className="text-muted-foreground">
                {" "}
                · {numbers.format(result.value.traffic.clicks)} clicks,{" "}
                {numbers.format(result.value.traffic.impressions)} impressions
              </span>
            ) : null}
          </dd>
          <dt className="text-muted-foreground">Top queries</dt>
          <dd>
            {describeSpan(result.value.queries)}
            <span className="text-muted-foreground">
              {" "}
              · {numbers.format(result.value.queries.distinct)} queries
            </span>
          </dd>
          <dt className="text-muted-foreground">Top pages</dt>
          <dd>
            {describeSpan(result.value.pages)}
            <span className="text-muted-foreground">
              {" "}
              · {numbers.format(result.value.pages.distinct)} pages
            </span>
          </dd>
        </dl>
      ) : null}
    </section>
  );
}
