import { integer, primaryKey, pgTable, text } from "drizzle-orm/pg-core";
import { projects } from "./app.schema";
import { HUB_REVENUE_PROVIDERS } from "@/shared/hubEnums";

// Postgres mirror. Column notes: see ../hub-revenue.schema.ts.
// ============================================================================
// Seenly growth hub, Revenue (fork feature, see FORK-CHANGES.md): daily
// subscription numbers per billing provider. UTC days.
// ============================================================================

// Amounts in the currency's minor units (cents), one row per currency the
// provider reported that day.
export const hubRevenueDaily = pgTable(
  "hub_revenue_daily",
  {
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    provider: text("provider", { enum: HUB_REVENUE_PROVIDERS }).notNull(),
    date: text("date").notNull(),
    currency: text("currency").notNull(),
    newSubscriptions: integer("new_subscriptions").notNull(),
    newTrials: integer("new_trials").notNull(),
    trialConversions: integer("trial_conversions"),
    revenue: integer("revenue").notNull(),
    refunds: integer("refunds").notNull(),
    refundCount: integer("refund_count").notNull(),
    // Area E addition: paid subscriptions active at the end of the day
    // (trials excluded); null when the provider does not say.
    activeSubscriptions: integer("active_subscriptions"),
  },
  (table) => [
    primaryKey({
      columns: [table.projectId, table.provider, table.date, table.currency],
    }),
  ],
);
