import { LoadError } from "@/client/features/settings/optic/layout";
import { BreakdownCard } from "../viz/BreakdownCard";
import { fmtCount } from "../viz/format";
import { RankList, type RankRow } from "../viz/RankList";
import {
  isAsset,
  type CrawlerPageRow,
  type CrawlerPages,
} from "./crawlerQueries";

// Seenly growth hub, Crawlers (fork feature, see FORK-CHANGES.md): the
// paths crawlers requested most, as a ranked list: pages (assets set
// apart), the paths that answered with errors, or every path. The chosen
// bot's paths when the screen is filtered to one.

function errorsOf(page: CrawlerPageRow) {
  return page.status["4xx"] + page.status["5xx"];
}

function readers(page: CrawlerPageRow): string {
  const names = page.bots.slice(0, 4).map((reader) => reader.bot);
  const more = page.bots.length - names.length;
  return `${names.join(", ")}${more > 0 ? ` +${more}` : ""}`;
}

function requestRow(page: CrawlerPageRow, oneBot: boolean): RankRow {
  const errors = errorsOf(page);
  return {
    key: page.path,
    label: page.path,
    value: page.requests,
    sub: (
      <>
        {oneBot ? null : (
          <span className="o-hubc-readers" title={readers(page)}>
            {readers(page)}
          </span>
        )}
        {errors > 0 ? (
          <span
            className="o-hubc-err"
            title={`${fmtCount(errors)} answered 4xx or 5xx`}
          >
            {oneBot ? "" : " · "}
            {fmtCount(errors)} err
          </span>
        ) : null}
      </>
    ),
  };
}

function errorRow(page: CrawlerPageRow): RankRow {
  const parts = [
    page.status["4xx"] ? `4xx ${fmtCount(page.status["4xx"])}` : null,
    page.status["5xx"] ? `5xx ${fmtCount(page.status["5xx"])}` : null,
  ].filter(Boolean);
  return {
    key: page.path,
    label: page.path,
    value: errorsOf(page),
    sub: <span className="o-hubc-err">{parts.join(" · ")}</span>,
  };
}

export function PagesPanel({
  data,
  loading,
  error,
  onRetry,
  retrying,
  bot,
}: {
  data: CrawlerPages | undefined;
  loading: boolean;
  error: unknown;
  onRetry: () => void;
  retrying: boolean;
  bot: string | null;
}) {
  const pages = data?.pages ?? [];
  const capped =
    data && data.total > data.pages.length ? (
      <p className="o-hubc-note">
        The {fmtCount(data.pages.length)} most requested of{" "}
        {fmtCount(data.total)} paths.
      </p>
    ) : null;
  const list = (
    rows: RankRow[],
    valueHead: string,
    title: string,
    empty: string,
  ) =>
    error && !data ? (
      <LoadError
        error={error}
        fallback="Paths could not be loaded."
        onRetry={onRetry}
        retrying={retrying}
      />
    ) : (
      <>
        <RankList
          rows={rows}
          loading={loading}
          labelHead="Path"
          valueHead={valueHead}
          limit={10}
          title={title}
          empty={empty}
        />
        {capped}
      </>
    );
  return (
    <BreakdownCard
      title={bot ? `Pages ${bot} crawled` : "Most crawled pages"}
      tabs={[
        {
          id: "pages",
          label: "Pages",
          content: list(
            pages
              .filter((page) => !isAsset(page.path))
              .map((page) => requestRow(page, Boolean(bot))),
            "Requests",
            "Crawled pages",
            "No crawler requested a page in this range.",
          ),
        },
        {
          id: "errors",
          label: "Errors",
          content: list(
            pages.filter((page) => errorsOf(page) > 0).map(errorRow),
            "Errors",
            "Paths answered with errors",
            "No crawler got a 4xx or 5xx answer in this range.",
          ),
        },
        {
          id: "all",
          label: "All paths",
          content: list(
            pages.map((page) => requestRow(page, Boolean(bot))),
            "Requests",
            "Every crawled path",
            "No crawler requested a path in this range.",
          ),
        },
      ]}
    />
  );
}
