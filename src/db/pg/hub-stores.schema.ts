import { integer, primaryKey, pgTable, text } from "drizzle-orm/pg-core";
import { projects } from "./app.schema";
import { HUB_STORES } from "@/shared/hubEnums";

// Postgres mirror. Column notes: see ../hub-stores.schema.ts.
// ============================================================================
// Seenly growth hub, Stores (fork feature, see FORK-CHANGES.md): App Store
// Connect analytics reports and Google Play statistics, per day and
// source. Dates are the store's own report days.
// ============================================================================

// source_type is the store's own name for the source ("App Store Search",
// "Web Referrer"; Play's traffic source). referrer is the referring app or
// web domain, campaign the App Store campaign (pt/ct) or Play UTM
// campaign; both "" when the store gives none. A metric the store does not
// report is null. Apple withholds rows under its 5-user threshold.
export const hubStoreDaily = pgTable(
  "hub_store_daily",
  {
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    store: text("store", { enum: HUB_STORES }).notNull(),
    date: text("date").notNull(),
    sourceType: text("source_type").notNull(),
    referrer: text("referrer").notNull(),
    campaign: text("campaign").notNull(),
    // App Store impressions; Play store listing views are page_views.
    impressions: integer("impressions"),
    pageViews: integer("page_views"),
    // First-time downloads (App Store) or store listing acquisitions /
    // installs (Play).
    downloads: integer("downloads"),
    redownloads: integer("redownloads"),
  },
  (table) => [
    primaryKey({
      columns: [
        table.projectId,
        table.store,
        table.date,
        table.sourceType,
        table.referrer,
        table.campaign,
      ],
    }),
  ],
);

// Per store, day and territory (ISO-2, upper case): App Store Connect's
// territory report and Play's per-country statistics, for the territory
// list and map. A metric the store does not report is null.
export const hubStoreTerritoryDaily = pgTable(
  "hub_store_territory_daily",
  {
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    store: text("store", { enum: HUB_STORES }).notNull(),
    date: text("date").notNull(),
    territory: text("territory").notNull(),
    impressions: integer("impressions"),
    pageViews: integer("page_views"),
    downloads: integer("downloads"),
  },
  (table) => [
    primaryKey({
      columns: [table.projectId, table.store, table.date, table.territory],
    }),
  ],
);
