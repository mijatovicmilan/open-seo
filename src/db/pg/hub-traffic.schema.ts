import { index, integer, primaryKey, pgTable, text } from "drizzle-orm/pg-core";
import { projects } from "./app.schema";
import { HUB_TRAFFIC_DIMENSIONS } from "@/shared/hubEnums";

// Postgres mirror. Column notes: see ../hub-traffic.schema.ts.
// ============================================================================
// Seenly growth hub, Traffic (fork feature, see FORK-CHANGES.md): visits
// per page and channel from PostHog, and signups attributed to the call to
// action that led to them. Dates are days in the PostHog project's zone.
// ============================================================================

// Sessions and visitors per landing page and channel. channel is PostHog's
// $channel_type ("Organic Search", "Direct", ...) or "AI Assistant" when
// the referrer or utm_source is an AI assistant in
// src/shared/trafficSources.ts. source is the registry's operator id when
// one is known ("openai", "google"), else "".
export const hubTrafficDaily = pgTable(
  "hub_traffic_daily",
  {
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    date: text("date").notNull(),
    path: text("path").notNull(),
    channel: text("channel").notNull(),
    source: text("source").notNull(),
    sessions: integer("sessions").notNull(),
    visitors: integer("visitors").notNull(),
  },
  (table) => [
    primaryKey({
      columns: [
        table.projectId,
        table.date,
        table.path,
        table.channel,
        table.source,
      ],
    }),
  ],
);

// The site's clicks: the first site event per click_id that carries one
// (cta_clicked, website_web_app_clicked, ...), with its placement. path is
// the page clicked on (last-page credit); landing_path is the session's
// first page (first-page credit).
export const hubCtaClicks = pgTable(
  "hub_cta_clicks",
  {
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    clickId: text("click_id").notNull(),
    clickedAt: text("clicked_at").notNull(),
    path: text("path").notNull(),
    landingPath: text("landing_path"),
    placement: text("placement"),
    channel: text("channel"),
    source: text("source"),
  },
  (table) => [
    primaryKey({ columns: [table.projectId, table.clickId] }),
    index("hub_cta_clicks_clicked_idx").on(table.projectId, table.clickedAt),
  ],
);

// The app's account_created events ({click_id}), the first account per
// click_id. A signup counts for its click when the click is at most 7
// days older; the rule is applied when reading, so it can change.
export const hubSignups = pgTable(
  "hub_signups",
  {
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    clickId: text("click_id").notNull(),
    createdAt: text("created_at").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.projectId, table.clickId] }),
    index("hub_signups_created_idx").on(table.projectId, table.createdAt),
  ],
);

// Sessions and visitors per day and channel by one dimension at a time
// (PostHog's $geoip_country_code as ISO-2, $device_type, $browser, $os,
// referrer, utm_source), for the breakdown cards. channel is the hub
// channel, as in hub_traffic_daily, so the cards follow a channel
// filter. value "" means PostHog could not tell. Days in the PostHog
// project's zone, like hub_traffic_daily.
export const hubTrafficDimsDaily = pgTable(
  "hub_traffic_dims_daily",
  {
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    date: text("date").notNull(),
    dimension: text("dimension", { enum: HUB_TRAFFIC_DIMENSIONS }).notNull(),
    value: text("value").notNull(),
    channel: text("channel").notNull().default(""),
    sessions: integer("sessions").notNull(),
    visitors: integer("visitors").notNull(),
  },
  (table) => [
    primaryKey({
      columns: [
        table.projectId,
        table.date,
        table.dimension,
        table.value,
        table.channel,
      ],
    }),
  ],
);
