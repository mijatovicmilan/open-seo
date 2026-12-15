import { index, integer, primaryKey, pgTable, text } from "drizzle-orm/pg-core";
import { projects } from "./app.schema";
import { GSC_AI_SEARCH_TYPES, BING_AI_EXPORT_KINDS } from "@/shared/hubEnums";

// Postgres mirror. Column notes: see ../hub-index.schema.ts.
// ============================================================================
// Seenly growth hub, Index (fork feature, see FORK-CHANGES.md): Google's
// AI search performance, URL Inspection results, Bing's index state per
// page and Bing's AI Performance exports.
// ============================================================================

// Search Console's generativeAi scope. Dates are Search Console's
// (Pacific) days; there is no position in this scope.
export const hubGscAiDailyTotals = pgTable(
  "hub_gsc_ai_daily_totals",
  {
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    date: text("date").notNull(),
    searchType: text("search_type", { enum: GSC_AI_SEARCH_TYPES }).notNull(),
    clicks: integer("clicks").notNull(),
    impressions: integer("impressions").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.projectId, table.date, table.searchType] }),
  ],
);

export const hubGscAiDailyPages = pgTable(
  "hub_gsc_ai_daily_pages",
  {
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    date: text("date").notNull(),
    searchType: text("search_type", { enum: GSC_AI_SEARCH_TYPES }).notNull(),
    path: text("path").notNull(),
    clicks: integer("clicks").notNull(),
    impressions: integer("impressions").notNull(),
  },
  (table) => [
    primaryKey({
      columns: [table.projectId, table.date, table.searchType, table.path],
    }),
  ],
);

// Pages waiting for a URL Inspection call. Search Console allows 2000 per
// property per day and 600 per minute, so the connector takes a few per
// tick, highest priority and oldest due first.
export const hubUrlInspectionQueue = pgTable(
  "hub_url_inspection_queue",
  {
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    path: text("path").notNull(),
    // The full URL to inspect, as Search Console knows the property.
    url: text("url").notNull(),
    priority: integer("priority").notNull().default(0),
    // Why it was queued ("new in sitemap", "recheck", "manual").
    reason: text("reason"),
    enqueuedAt: text("enqueued_at").notNull(),
    dueAt: text("due_at").notNull(),
    attempts: integer("attempts").notNull().default(0),
    lastError: text("last_error"),
  },
  (table) => [
    primaryKey({ columns: [table.projectId, table.path] }),
    index("hub_url_inspection_queue_due_idx").on(table.projectId, table.dueAt),
  ],
);

// Every URL Inspection result kept (indexStatusResult), so the page
// timeline can show when a page became indexed.
export const hubUrlInspections = pgTable(
  "hub_url_inspections",
  {
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    path: text("path").notNull(),
    inspectedAt: text("inspected_at").notNull(),
    // PASS, PARTIAL, FAIL, NEUTRAL, as Google names them.
    verdict: text("verdict").notNull(),
    coverageState: text("coverage_state"),
    indexingState: text("indexing_state"),
    robotsTxtState: text("robots_txt_state"),
    pageFetchState: text("page_fetch_state"),
    crawledAs: text("crawled_as"),
    lastCrawlTime: text("last_crawl_time"),
    googleCanonical: text("google_canonical"),
    userCanonical: text("user_canonical"),
    richResultsVerdict: text("rich_results_verdict"),
    inspectionLink: text("inspection_link"),
  },
  (table) => [
    primaryKey({ columns: [table.projectId, table.path, table.inspectedAt] }),
  ],
);

// Bing's GetUrlInfo per page, the latest answer. A page's Bing state is
// read from this and Bing's page impressions: impressions = proven
// indexed, crawled without impressions = crawled, no proof; else unknown.
export const hubBingUrlInfo = pgTable(
  "hub_bing_url_info",
  {
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    path: text("path").notNull(),
    checkedAt: text("checked_at").notNull(),
    httpStatus: integer("http_status"),
    lastCrawledAt: text("last_crawled_at"),
    discoveredAt: text("discovered_at"),
  },
  (table) => [primaryKey({ columns: [table.projectId, table.path] })],
);

// Bing AI Performance CSV exports (Bing has no API for them). One import
// per uploaded file; its rows cover the period the export was made for.
export const hubBingAiImports = pgTable(
  "hub_bing_ai_imports",
  {
    id: text("id").primaryKey(),
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    kind: text("kind", { enum: BING_AI_EXPORT_KINDS }).notNull(),
    fileName: text("file_name").notNull(),
    periodStart: text("period_start"),
    periodEnd: text("period_end"),
    rowCount: integer("row_count").notNull(),
    importedAt: text("imported_at").notNull(),
  },
  (table) => [
    index("hub_bing_ai_imports_project_idx").on(
      table.projectId,
      table.importedAt,
    ),
  ],
);

// Citations per page over the import's period (the "pages" export).
export const hubBingAiPages = pgTable(
  "hub_bing_ai_pages",
  {
    importId: text("import_id")
      .notNull()
      .references(() => hubBingAiImports.id, { onDelete: "cascade" }),
    path: text("path").notNull(),
    citations: integer("citations").notNull(),
  },
  (table) => [primaryKey({ columns: [table.importId, table.path] })],
);

// Grounding queries over the import's period (the "queries" export).
export const hubBingAiQueries = pgTable(
  "hub_bing_ai_queries",
  {
    importId: text("import_id")
      .notNull()
      .references(() => hubBingAiImports.id, { onDelete: "cascade" }),
    query: text("query").notNull(),
    citations: integer("citations").notNull(),
    intent: text("intent"),
    topic: text("topic"),
  },
  (table) => [primaryKey({ columns: [table.importId, table.query] })],
);

// Site citations per day (the time-series export). A later import of the
// same day replaces it.
export const hubBingAiDaily = pgTable(
  "hub_bing_ai_daily",
  {
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    date: text("date").notNull(),
    citations: integer("citations").notNull(),
    citedPages: integer("cited_pages"),
    importId: text("import_id")
      .notNull()
      .references(() => hubBingAiImports.id, { onDelete: "cascade" }),
  },
  (table) => [primaryKey({ columns: [table.projectId, table.date] })],
);
