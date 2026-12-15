import { queryClient } from "@/client/tanstack-db/queryClient";
import { googleConnectionOptions } from "@/client/features/integrations/googleProviders";
import { createFileRoute } from "@tanstack/react-router";
import { GoogleConnectionCard } from "@/client/features/integrations/GoogleConnectionCard";
// Fork addition (FORK-CHANGES.md): Google Analytics or PostHog per project.
import { AnalyticsSourceSection } from "@/client/features/posthog/AnalyticsSourceSection";
import { CrawlerAccessSettings } from "@/client/features/settings/CrawlerAccessSettings";
import { EmbedSettings } from "@/client/features/embeds/EmbedSettings";
import { IndexNowSettings } from "@/client/features/settings/IndexNowSettings";
// Fork addition (FORK-CHANGES.md): Bing Webmaster Tools per project.
import { BingWebmasterCard } from "@/client/features/bing/BingWebmasterCard";
// Fork addition (FORK-CHANGES.md): the Seenly growth hub's connectors.
import { SourcesSection } from "@/client/features/hub/SourcesSection";
import { AttributionSection } from "@/client/features/hub/AttributionSection";

export const Route = createFileRoute(
  "/_app/p/$projectId/settings/integrations",
)({
  loader: ({ params }) => {
    // Start both database checks on link intent without holding up navigation.
    void queryClient.prefetchQuery(
      googleConnectionOptions("gsc", params.projectId),
    );
    void queryClient.prefetchQuery(
      googleConnectionOptions("ga4", params.projectId),
    );
  },
  component: ProjectIntegrationsRoute,
});

function ProjectIntegrationsRoute() {
  const { projectId } = Route.useParams();

  return (
    <>
      {/* The ids are the targets old #search-console / #google-analytics deep
          links are redirected to from the settings index. Each card's title
          names its integration, so the sections carry no heading. */}
      {/* Fork addition (FORK-CHANGES.md): Bing Webmaster Tools beside Search
          Console; the analytics source picker wraps the GA4 card. */}
      <div className="o-ws-pair">
        <section id="search-console" className="o-ws-anchor">
          <GoogleConnectionCard provider="gsc" projectId={projectId} />
        </section>
        <section id="bing-webmaster" className="o-ws-anchor">
          <BingWebmasterCard projectId={projectId} />
        </section>
      </div>

      <section id="google-analytics" className="o-ws-anchor">
        <AnalyticsSourceSection projectId={projectId}>
          <GoogleConnectionCard provider="ga4" projectId={projectId} />
        </AnalyticsSourceSection>
      </section>

      {/* Fork addition (FORK-CHANGES.md): Seenly's click_id attribution
          and its connectors. */}
      <AttributionSection projectId={projectId} />
      <SourcesSection projectId={projectId} />

      <EmbedSettings projectId={projectId} />

      <IndexNowSettings projectId={projectId} />

      <CrawlerAccessSettings projectId={projectId} />
    </>
  );
}
