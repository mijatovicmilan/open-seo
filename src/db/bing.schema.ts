import {
  index,
  integer,
  primaryKey,
  real,
  sqliteTable,
  text,
} from "drizzle-orm/sqlite-core";
import { sql } from "drizzle-orm";
import { projects } from "./app.schema";
import { organization } from "./better-auth-schema";

// ============================================================================
// Bing Webmaster Tools (fork feature, see FORK-CHANGES.md). A Bing API key
// belongs to one Bing user and covers every site that user verified, so it
// is stored once per organization and can serve several projects; each
// project picks one of the key's sites.
// ============================================================================

const isoNow = sql`(strftime('%Y-%m-%dT%H:%M:%fZ','now'))`;

// The key is encrypted with BETTER_AUTH_SECRET (as OAuth tokens and PostHog
// keys are) and only its last four characters are ever shown.
export const bingCredentials = sqliteTable(
  "bing_credentials",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    encryptedKey: text("encrypted_key").notNull(),
    // "abcd": the key's last four characters, for display.
    keyHint: text("key_hint").notNull(),
    createdAt: text("created_at").notNull().default(isoNow),
    updatedAt: text("updated_at").notNull().default(isoNow),
  },
  (table) => [index("bing_credentials_org_idx").on(table.organizationId)],
);

export const bingConnections = sqliteTable(
  "bing_connections",
  {
    projectId: text("project_id")
      .primaryKey()
      .references(() => projects.id, { onDelete: "cascade" }),
    credentialId: text("credential_id")
      .notNull()
      .references(() => bingCredentials.id, { onDelete: "cascade" }),
    // Stored verbatim from GetUserSites ("https://example.com/"); Bing
    // matches it as given.
    siteUrl: text("site_url").notNull(),
    // The last sync attempt, and Bing's error when it failed (null after a
    // good one).
    syncedAt: text("synced_at"),
    syncError: text("sync_error"),
    createdAt: text("created_at").notNull().default(isoNow),
    updatedAt: text("updated_at").notNull().default(isoNow),
  },
  (table) => [index("bing_connections_credential_idx").on(table.credentialId)],
);

// Site clicks and impressions per day (GetRankAndTrafficStats), in the
// Pacific days Bing reports. Each sync rewrites the days Bing returned, so
// days older than Bing's own window stay stored.
export const bingDailyTotals = sqliteTable(
  "bing_daily_totals",
  {
    projectId: text("project_id")
      .notNull()
      .references(() => bingConnections.projectId, { onDelete: "cascade" }),
    date: text("date").notNull(),
    clicks: integer("clicks").notNull(),
    impressions: integer("impressions").notNull(),
  },
  (table) => [primaryKey({ columns: [table.projectId, table.date] })],
);

// Bing's top queries (kind "query") and top pages (kind "page") per date
// it reports them (GetQueryStats, GetPageStats).
export const bingDailyTerms = sqliteTable(
  "bing_daily_terms",
  {
    projectId: text("project_id")
      .notNull()
      .references(() => bingConnections.projectId, { onDelete: "cascade" }),
    kind: text("kind", { enum: ["query", "page"] }).notNull(),
    date: text("date").notNull(),
    term: text("term").notNull(),
    clicks: integer("clicks").notNull(),
    impressions: integer("impressions").notNull(),
    // Bing's average position over the term's impressions.
    position: real("position").notNull(),
  },
  (table) => [
    primaryKey({
      columns: [table.projectId, table.kind, table.date, table.term],
    }),
  ],
);
