import {
  index,
  primaryKey,
  real,
  pgTable,
  text,
  integer,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { projects } from "./app.schema";
import {
  CRUX_METRICS,
  CRUX_FORM_FACTORS,
  HUB_ANNOTATION_SEVERITIES,
  HUB_SENTRY_SCOPES,
} from "@/shared/hubEnums";

// Postgres mirror. Column notes: see ../hub-quality.schema.ts.
// ============================================================================
// Seenly growth hub, Quality (fork feature, see FORK-CHANGES.md): Chrome
// UX Report history, Sentry issues, and the annotations every hub chart
// and the page timeline draw.
// ============================================================================

// One CrUX History collection period (28 days ending period_end) per
// metric. path "" is the whole origin. p75 is milliseconds, CLS unitless;
// good and poor are the shares of experiences (0..1).
export const hubCruxHistory = pgTable(
  "hub_crux_history",
  {
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    path: text("path").notNull(),
    formFactor: text("form_factor", { enum: CRUX_FORM_FACTORS }).notNull(),
    periodEnd: text("period_end").notNull(),
    metric: text("metric", { enum: CRUX_METRICS }).notNull(),
    p75: real("p75"),
    good: real("good"),
    poor: real("poor"),
  },
  (table) => [
    primaryKey({
      columns: [
        table.projectId,
        table.path,
        table.formFactor,
        table.periodEnd,
        table.metric,
      ],
    }),
  ],
);

export const hubSentryIssues = pgTable(
  "hub_sentry_issues",
  {
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    issueId: text("issue_id").notNull(),
    title: text("title").notNull(),
    culprit: text("culprit"),
    level: text("level"),
    status: text("status"),
    firstSeen: text("first_seen").notNull(),
    lastSeen: text("last_seen").notNull(),
    events: integer("events").notNull(),
    users: integer("users").notNull(),
    // The page the issue happens on, when Sentry's URL tag gives one.
    path: text("path"),
    release: text("release"),
    permalink: text("permalink"),
    // The site's, the API's or the mobile app's, from its Sentry project.
    scope: text("scope", { enum: HUB_SENTRY_SCOPES }).notNull().default("web"),
  },
  (table) => [
    primaryKey({ columns: [table.projectId, table.issueId] }),
    index("hub_sentry_issues_last_seen_idx").on(
      table.projectId,
      table.lastSeen,
    ),
  ],
);

// Things worth marking on a chart: a release, a new Sentry issue, a Core
// Web Vitals change, a sitemap change. path null is site-wide. Unique per
// source and external id, so a sync can upsert them.
export const hubAnnotations = pgTable(
  "hub_annotations",
  {
    id: text("id").primaryKey(),
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    // The connector id that made it ("sentry", "crux", "sitemap").
    source: text("source").notNull(),
    externalId: text("external_id").notNull(),
    kind: text("kind").notNull(),
    date: text("date").notNull(),
    at: text("at"),
    path: text("path"),
    title: text("title").notNull(),
    detail: text("detail"),
    url: text("url"),
    severity: text("severity", { enum: HUB_ANNOTATION_SEVERITIES }).notNull(),
  },
  (table) => [
    uniqueIndex("hub_annotations_source_idx").on(
      table.projectId,
      table.source,
      table.externalId,
    ),
    index("hub_annotations_date_idx").on(table.projectId, table.date),
  ],
);
