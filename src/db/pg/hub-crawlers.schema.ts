import {
  boolean,
  integer,
  primaryKey,
  pgTable,
  text,
} from "drizzle-orm/pg-core";
import { projects } from "./app.schema";
import { BOT_ROLES, HTTP_STATUS_CLASSES } from "@/shared/hubEnums";

// Postgres mirror. Column notes: see ../hub-crawlers.schema.ts.
// ============================================================================
// Seenly growth hub, Crawlers (fork feature, see FORK-CHANGES.md). Daily
// aggregates of Cloudflare's httpRequestsAdaptiveGroups, never raw rows.
// Dates are UTC days. Counts are Cloudflare's sampled estimates.
// ============================================================================

export const hubCrawlerDaily = pgTable(
  "hub_crawler_daily",
  {
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    date: text("date").notNull(),
    path: text("path").notNull(),
    // The agent token from src/shared/trafficSources.ts ("GPTBot"), or
    // "Other bot". Operator and role are what the registry said at ingest.
    bot: text("bot").notNull(),
    operator: text("operator").notNull(),
    botRole: text("bot_role", { enum: BOT_ROLES }).notNull(),
    // Cloudflare named a verifiedBotCategory for these requests.
    verified: boolean("verified").notNull(),
    statusClass: text("status_class", { enum: HTTP_STATUS_CLASSES }).notNull(),
    requests: integer("requests").notNull(),
  },
  (table) => [
    primaryKey({
      columns: [
        table.projectId,
        table.date,
        table.path,
        table.bot,
        table.verified,
        table.statusClass,
      ],
    }),
  ],
);
