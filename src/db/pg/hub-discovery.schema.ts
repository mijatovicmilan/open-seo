import {
  index,
  integer,
  pgTable,
  text,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { projects } from "./app.schema";
import {
  HUB_INSIGHT_STATUSES,
  HUB_INSIGHT_SEVERITIES,
} from "@/shared/hubEnums";

// Postgres mirror. Column notes: see ../hub-discovery.schema.ts.
// ============================================================================
// Seenly growth hub, Discovery (fork feature, see FORK-CHANGES.md): the
// inbox of insights. Each insight has a stable key (kind plus subject, e.g.
// "crawler_drop:/pricing"), so re-running the rules updates the same row
// instead of adding another, and the owner's choice (done, dismissed,
// snoozed) survives the next run.
// ============================================================================

export const hubInsights = pgTable(
  "hub_insights",
  {
    id: text("id").primaryKey(),
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    key: text("key").notNull(),
    kind: text("kind").notNull(),
    path: text("path"),
    title: text("title").notNull(),
    body: text("body"),
    severity: text("severity", { enum: HUB_INSIGHT_SEVERITIES }).notNull(),
    status: text("status", { enum: HUB_INSIGHT_STATUSES }).notNull(),
    // The sources and numbers the rule saw, as JSON, only for showing them.
    evidence: text("evidence"),
    // What acting on it is worth (0-100) and what it takes (1 quick fix,
    // 2 some work, 3 a rewrite); the inbox ranks by value per effort.
    value: integer("value").notNull().default(0),
    effort: integer("effort").notNull().default(2),
    firstSeenAt: text("first_seen_at").notNull(),
    lastSeenAt: text("last_seen_at").notNull(),
    // When the rule stopped firing (the condition cleared).
    clearedAt: text("cleared_at"),
    snoozedUntil: text("snoozed_until"),
    // Why the owner dismissed it.
    dismissReason: text("dismiss_reason"),
    statusChangedAt: text("status_changed_at"),
  },
  (table) => [
    uniqueIndex("hub_insights_key_idx").on(table.projectId, table.key),
    index("hub_insights_status_idx").on(table.projectId, table.status),
  ],
);
