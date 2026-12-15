import { z } from "zod";
import { buildProjectMeta } from "@/server/mcp/context";
import { mcpResponse } from "@/server/mcp/formatters";
import { optionalMetaOutputSchema } from "@/server/mcp/output-schemas";
import { withMcpProjectAuth } from "@/server/mcp/project-auth";
import { projectIdSchema } from "@/server/mcp/schemas";
import { formatMcpTable } from "@/server/mcp/table";
import { buildDashboardUrl } from "@/server/mcp/urls";
import { DiscoveryService } from "@/server/features/hub/discovery/DiscoveryService";
import { FlowService } from "@/server/features/hub/flow/FlowService";
import type { DiscoveryFreshness } from "@/server/features/hub/discovery/discoveryPages";
import {
  DISCOVERY_FILTERS,
  matchesFilter,
} from "@/types/schemas/hub-discovery";

// Fork addition (FORK-CHANGES.md): the Seenly growth hub's Discovery view
// over MCP: the joined page rows, one page's timeline and change read, the
// inbox, and the flow from being found to paying. Read-only, no credits.

const inputSchema = {
  projectId: projectIdSchema,
  view: z
    .enum(["pages", "page", "inbox", "flow"])
    .describe(
      "pages: one row per page; page: one page's timeline and change read (needs path); inbox: the open insights; flow: found to paying, for the site or one page (path).",
    ),
  days: z
    .union([z.literal(7), z.literal(28), z.literal(90)])
    .optional()
    .default(28)
    .describe("Range in days for pages, page and flow."),
  path: z
    .string()
    .trim()
    .min(1)
    .max(2_000)
    .optional()
    .describe(
      'The page\'s path, e.g. "/pricing". Required for view "page"; for view "flow", that page\'s flow.',
    ),
  filter: z
    .enum(DISCOVERY_FILTERS)
    .optional()
    .default("all")
    .describe("Narrow the pages view."),
  change: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional()
    .describe(
      "For view page: the annotated day to read the change for; defaults to the newest readable one.",
    ),
  limit: z.number().int().min(1).max(200).optional().default(50),
} as const;

type Args = z.infer<z.ZodObject<typeof inputSchema>>;

const percent = (share: number) => `${Math.round(share * 1000) / 10}%`;

function freshnessText(freshness: DiscoveryFreshness): string {
  const { stalest, sources } = freshness;
  const failing = sources.filter((source) => source.failing);
  const parts = [
    stalest
      ? `Stalest source: ${stalest.label}, last synced ${stalest.lastSuccessAt}${stalest.dataThrough ? `, data through ${stalest.dataThrough}` : ""}.`
      : sources.length === 0
        ? "No source connected yet."
        : "No source has synced yet.",
  ];
  if (failing.length > 0) {
    parts.push(
      `Last run failed: ${failing.map((source) => source.label).join(", ")}.`,
    );
  }
  return parts.join(" ");
}

export const pageDiscoveryTool = {
  name: "page_discovery",
  config: {
    title: "Page discovery",
    description:
      "The Seenly growth hub's per-page view: who comes to each page, from where and why. view=pages joins, per page, Google's index verdict (URL Inspection), Bing's state, crawler requests by role with 4xx/5xx, Search Console clicks and impressions, Google AI search impressions, visits by channel (AI assistants, Google, Bing, direct, other), CTA clicks and signups (first- and last-page credit) and store views; filter narrows it (e.g. ai_no_visits, visited_not_indexed). view=page gives one page's day-by-day timeline with index changes and annotations (releases, error spikes, Core Web Vitals changes) and a change read for an annotated day against same-type pages, with its confidence. view=inbox lists open insights ranked by value per effort, each with its evidence and sources; a site-wide one (AI bots read pages no AI assistant sends visits to) lists its pages in evidence.pages. view=flow gives the steps found, indexed, shown, visited, clicked, signed up, store and paying, each with its number against the range before, the share moving to the next step, a by-channel split (AI, Google, Bing, direct, other) where attributable, its sources and freshness, and when empty the reason and the fix; fallbacks and sandbox test data are labelled; the site's flow also lists its top pages by visits, each with crawler requests, Google's index state, impressions, visits, clicks and signups (landing-page credit). Every answer has a freshness block (the stalest source) and links into the app. Reads stored data only; no credits.",
    inputSchema,
    outputSchema: z.looseObject({
      view: z.string(),
      ...optionalMetaOutputSchema,
    }),
    annotations: {
      readOnlyHint: true,
      openWorldHint: false,
      destructiveHint: false,
    },
  },
  handler: withMcpProjectAuth(async (args: Args, context) => {
    const screen = `/p/${args.projectId}/discovery`;
    const link = (params: Record<string, string | number | undefined>) =>
      buildDashboardUrl(context.baseUrl, screen, params);
    const meta = buildProjectMeta(context, args.projectId, screen, {
      days: args.days === 28 ? undefined : args.days,
    });

    if (args.view === "inbox") {
      const inbox = await DiscoveryService.getInbox(args.projectId);
      const open = inbox.open.slice(0, args.limit).map((insight) => ({
        id: insight.id,
        kind: insight.kind,
        state: insight.state,
        severity: insight.severity,
        path: insight.path,
        title: insight.title,
        body: insight.body,
        value: insight.value,
        effort: insight.effort,
        evidence: insight.evidence,
        firstSeenAt: insight.firstSeenAt,
        // A site-wide insight's pages are in its evidence and this filter.
        url: insight.path
          ? link({ page: insight.path })
          : link({
              filter:
                insight.kind === "ai_unvisited" ? "ai_no_visits" : undefined,
            }),
      }));
      return mcpResponse({
        text: `${open.length} open insights (${inbox.snoozed.length} snoozed, ${inbox.closed.length} closed in 30 days). Rules last ran ${inbox.lastRunAt ?? "never"}.\n${formatMcpTable(
          open,
          [
            { header: "severity", value: (row) => row.severity },
            { header: "title", value: (row) => row.title },
            {
              header: "sources",
              value: (row) => row.evidence.sources.join(", "),
            },
            {
              header: "value/effort",
              value: (row) => `${row.value}/${row.effort}`,
            },
          ],
        )}`,
        meta,
        structuredContent: {
          view: "inbox",
          freshness: { rulesLastRunAt: inbox.lastRunAt },
          open,
          snoozed: inbox.snoozed.length,
          closed: inbox.closed.length,
          appUrl: link({}),
        },
      });
    }

    if (args.view === "flow") {
      const flow = await FlowService.getFlow({
        projectId: args.projectId,
        days: args.days,
        path: args.path,
      });
      const sandbox = flow.steps.some((step) => step.testData)
        ? "Paying is Paddle sandbox test data, not real revenue.\n"
        : "";
      return mcpResponse({
        text: `Flow for ${flow.path ?? "the site"}, last ${args.days} days against the ${args.days} before.\n${sandbox}${formatMcpTable(
          flow.steps,
          [
            { header: "step", value: (row) => row.label },
            { header: "value", value: (row) => row.value ?? "" },
            { header: "previous", value: (row) => row.previous ?? "" },
            { header: "unit", value: (row) => row.unit },
            {
              header: "toNext",
              value: (row) =>
                row.toNext && row.toNext.share !== null
                  ? `${percent(row.toNext.share)} ${row.toNext.label}`
                  : "",
            },
            {
              header: "status",
              value: (row) =>
                row.empty
                  ? `${row.empty.reason} Fix: ${row.empty.fix}`
                  : [row.testData ? "TEST DATA" : "", ...row.notes]
                      .filter(Boolean)
                      .join(" "),
            },
          ],
        )}`,
        meta: { ...meta, url: link({ days: args.days }) },
        structuredContent: { view: "flow", ...flow, appUrl: link({}) },
      });
    }

    if (args.view === "page") {
      if (!args.path) throw new Error('view "page" needs a path.');
      const detail = await DiscoveryService.getPage({
        projectId: args.projectId,
        path: args.path,
        days: args.days,
        change: args.change ?? null,
      });
      const active = detail.timeline.filter(
        (day) =>
          day.events.length > 0 ||
          day.crawl.ai + day.crawl.search + day.crawl.other > 0 ||
          day.search.impressions > 0 ||
          Object.values(day.visits).some((value) => value > 0),
      );
      const reads = detail.changes.reads.map((entry) => entry.summary);
      return mcpResponse({
        text: `${detail.path}: ${detail.row ? "" : "no row in the range. "}${freshnessText(detail.freshness)}\n${
          reads.length > 0
            ? `Change on ${detail.changes.chosen}: ${reads.join(" ")}\n`
            : "No annotated change to read.\n"
        }${formatMcpTable(active.slice(0, args.limit), [
          { header: "date", value: (day) => day.date },
          { header: "aiCrawls", value: (day) => day.crawl.ai },
          { header: "searchCrawls", value: (day) => day.crawl.search },
          { header: "botErrors", value: (day) => day.crawl.errors },
          { header: "clicks", value: (day) => day.search.clicks },
          { header: "impressions", value: (day) => day.search.impressions },
          { header: "aiImpressions", value: (day) => day.aiImpressions },
          {
            header: "visits",
            value: (day) =>
              Object.values(day.visits).reduce((sum, value) => sum + value, 0),
          },
          { header: "signups", value: (day) => day.signups },
          {
            header: "events",
            value: (day) =>
              day.events
                .map((event) => `${event.title} (${event.source})`)
                .join("; "),
          },
        ])}`,
        meta: { ...meta, url: link({ page: detail.path, days: args.days }) },
        structuredContent: {
          view: "page",
          freshness: detail.freshness,
          range: detail.range,
          page: detail.row,
          timeline: active.slice(0, args.limit),
          changes: detail.changes,
          appUrl: link({ page: detail.path, days: args.days }),
        },
      });
    }

    const data = await DiscoveryService.getPages(args.projectId, args.days);
    const shown = data.pages.filter((page) => matchesFilter(page, args.filter));
    const rows = shown.slice(0, args.limit).map((page) => ({
      ...page,
      appUrl: link({ page: page.path, days: args.days }),
    }));
    return mcpResponse({
      text: `${shown.length} pages (${args.filter}), ${rows.length} shown, last ${args.days} days. ${freshnessText(data.freshness)}\n${formatMcpTable(
        rows,
        [
          { header: "path", value: (row) => row.path },
          {
            header: "google",
            value: (row) => row.googleReason?.label ?? row.google,
          },
          { header: "bing", value: (row) => row.bing },
          { header: "aiCrawls", value: (row) => row.crawl.ai },
          { header: "botErrors", value: (row) => row.crawl.errors },
          { header: "clicks", value: (row) => row.search.clicks },
          { header: "aiImpressions", value: (row) => row.aiImpressions },
          { header: "visits", value: (row) => row.visits.total },
          { header: "aiVisits", value: (row) => row.visits.ai },
          {
            header: "signups",
            value: (row) => Math.max(row.cta.signupsFirst, row.cta.signupsLast),
          },
        ],
      )}`,
      meta: {
        ...meta,
        url: link({
          days: args.days === 28 ? undefined : args.days,
          filter: args.filter === "all" ? undefined : args.filter,
        }),
      },
      structuredContent: {
        view: "pages",
        freshness: data.freshness,
        range: data.range,
        sources: data.sources,
        counts: data.counts,
        totalRowCount: shown.length,
        rowCount: rows.length,
        pages: rows,
      },
    });
  }),
};
