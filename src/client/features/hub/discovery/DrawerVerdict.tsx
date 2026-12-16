import type { ReactNode } from "react";
import {
  ArrowSquareOutIcon,
  CheckCircleIcon,
  MinusCircleIcon,
  QuestionIcon,
  WarningCircleIcon,
} from "@phosphor-icons/react";
import { cssVars } from "@/client/components/optic";
import { formatRelativeTime } from "@/client/lib/relative-time";
import { safeHttpUrl } from "@/shared/safe-url";
import { BingState, NOT_MEANT } from "./cells";
import type { DiscoveryPageData } from "./discoveryQueries";

// Seenly growth hub, Discovery (fork feature, see FORK-CHANGES.md): the top
// of the page drawer, in the order of Search Console's URL Inspection: is
// the page on Google, why not and who can fix it, the canonical the page
// declares against the one Google chose, the sitemap, Google's last crawl
// and Bing's state.

/** Coverage reasons Google's own systems decide; the rest the site fixes
 *  (Search Console's "Source" column). */
const GOOGLE_DECIDES = new Set([
  "crawled_not_indexed",
  "discovered_not_indexed",
  "duplicate_google_canonical",
]);

const CRAWLED_AS: Record<string, string> = {
  MOBILE: "Googlebot smartphone",
  DESKTOP: "Googlebot desktop",
};

/** "/pricing" for a URL on any host; the URL itself when it is no URL. */
function pathOf(url: string) {
  try {
    const parsed = new URL(url);
    return `${parsed.pathname}${parsed.search}`;
  } catch {
    return url;
  }
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <>
      <dt>{label}</dt>
      <dd>{children}</dd>
    </>
  );
}

type Data = DiscoveryPageData;

/** The verdict's icon, colour and headline. */
function verdictHead(data: Data) {
  const { row, sources } = data;
  const notMeant = row?.notMeantToRank ?? null;
  if (notMeant) {
    return {
      icon: MinusCircleIcon,
      color: "var(--o-ink-3)",
      title: `Not meant to rank: ${NOT_MEANT[notMeant]}`,
    };
  }
  if (row?.google === "indexed") {
    return {
      icon: CheckCircleIcon,
      color: "var(--o-good)",
      title: "On Google",
    };
  }
  if (row?.google === "not_indexed") {
    return {
      icon: WarningCircleIcon,
      color: "var(--o-bad)",
      title: `Not on Google: ${row.googleReason?.label ?? "not indexed"}`,
    };
  }
  return {
    icon: QuestionIcon,
    color: "var(--o-ink-3)",
    title: sources.inspection
      ? "Not inspected yet"
      : "URL Inspection is not connected",
  };
}

function Canonical({
  declared,
  chosen,
}: {
  declared: string | null;
  chosen: string | null;
}) {
  if (declared && chosen && declared !== chosen) {
    return (
      <span className="text-(--o-warn)">
        Yours {pathOf(declared)} · Google chose {pathOf(chosen)}
      </span>
    );
  }
  const url = chosen ?? declared ?? "";
  return (
    <span title={url}>
      {pathOf(url)}
      {declared && chosen ? " · Google agrees" : ""}
    </span>
  );
}

function VerdictFacts({ data }: { data: Data }) {
  const { row, inspection, sources } = data;
  const reason = row?.notMeantToRank ? null : (row?.googleReason ?? null);
  const declared = inspection?.userCanonical ?? null;
  const chosen = inspection?.googleCanonical ?? null;
  const crawled = inspection?.lastCrawlTime ?? null;
  const crawledAs = inspection?.crawledAs ?? null;
  return (
    <dl className="o-disc-facts">
      {reason ? (
        <Fact label="Who can fix it">
          {GOOGLE_DECIDES.has(reason.key) ? "Google decides" : "Your site"}
        </Fact>
      ) : null}
      {declared || chosen ? (
        <Fact label="Canonical">
          <Canonical declared={declared} chosen={chosen} />
        </Fact>
      ) : null}
      <Fact label="In the sitemap">{row?.inSitemap ? "Yes" : "No"}</Fact>
      {crawled ? (
        <Fact label="Last Google crawl">
          {formatRelativeTime(crawled)}
          {crawledAs ? ` · ${CRAWLED_AS[crawledAs] ?? crawledAs}` : ""}
        </Fact>
      ) : null}
      {inspection?.robotsTxtState === "DISALLOWED" ? (
        <Fact label="robots.txt">
          <span className="text-(--o-bad)">Blocks Google</span>
        </Fact>
      ) : null}
      {sources.bing && row ? (
        <Fact label="Bing">
          <BingState row={row} />
        </Fact>
      ) : null}
    </dl>
  );
}

export function DrawerVerdict({ data }: { data: Data }) {
  const { row, inspection } = data;
  const head = verdictHead(data);
  const Icon = head.icon;
  const reason = row?.notMeantToRank ? null : (row?.googleReason ?? null);
  const link = row?.inspectionLink ?? inspection?.inspectionLink ?? null;
  const href = link ? safeHttpUrl(link) : null;
  return (
    <section className="o-disc-verdict" aria-label="Index verdict">
      <div
        className="o-disc-verdict-head"
        style={cssVars({ "--c": head.color })}
      >
        <Icon aria-hidden weight="fill" />
        <div className="min-w-0">
          <h3>{head.title}</h3>
          <p>
            {inspection
              ? `${inspection.coverageState ?? inspection.verdict} · inspected ${formatRelativeTime(inspection.inspectedAt)}`
              : "Google has not been asked about this page yet."}
          </p>
        </div>
        {href ? (
          <a
            className="o-btn o-btn-quiet o-sm"
            href={href}
            target="_blank"
            rel="noreferrer"
          >
            Search Console
            <ArrowSquareOutIcon aria-hidden />
          </a>
        ) : null}
      </div>
      {reason ? <p className="o-disc-verdict-fix">{reason.fix}</p> : null}
      <VerdictFacts data={data} />
    </section>
  );
}
