import { useQuery } from "@tanstack/react-query";
import {
  isSpendConfirmed,
  needsSpendConfirmation,
  refetchUnlessAskingToSpend,
  spendScope,
} from "@/client/features/dataforseo-usage/spendConfirmation";
import { getErrorCode } from "@/client/lib/error-messages";
import { getDomainOverview } from "@/serverFunctions/domain";
import type { ResearchScope } from "@/shared/researchScope";

type Input = {
  projectId: string;
  domain: string;
  scope: ResearchScope;
  locationCode: number | undefined;
};

export function useDomainOverviewQuery(input: Input) {
  const trimmedDomain = input.domain.trim();

  return useQuery({
    enabled: trimmedDomain !== "",
    queryKey: [
      "domain-overview",
      input.projectId,
      trimmedDomain,
      input.scope,
      input.locationCode,
    ],
    queryFn: () =>
      getDomainOverview({
        data: {
          projectId: input.projectId,
          domain: trimmedDomain,
          scope: input.scope,
          locationCode: input.locationCode,
          // Fork addition (FORK-CHANGES.md): Search, or the cost prompt,
          // confirmed it. A tile, a link or a reopened tab did not.
          confirmed: isSpendConfirmed(spendScope("domain", input.projectId)),
        },
      }),
    staleTime: 5 * 60_000,
    refetchOnWindowFocus: refetchUnlessAskingToSpend,
    refetchOnReconnect: refetchUnlessAskingToSpend,
    // Out of credits, a retry cannot succeed, so show the get-credits card now.
    retry: (failureCount, error) =>
      failureCount < 3 &&
      getErrorCode(error) !== "INSUFFICIENT_CREDITS" &&
      !needsSpendConfirmation(error),
  });
}

export type DomainOverview = NonNullable<
  ReturnType<typeof useDomainOverviewQuery>["data"]
>;
