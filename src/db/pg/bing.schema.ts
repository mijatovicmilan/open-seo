import {
  index,
  integer,
  pgTable,
  primaryKey,
  real,
  text,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { projects } from "./app.schema";
import { organization } from "./better-auth-schema";

// Postgres mirror. Column notes: see ../bing.schema.ts.

const isoNow = sql`to_char(now() AT TIME ZONE 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')`;

export const bingCredentials = pgTable(
  "bing_credentials",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    encryptedKey: text("encrypted_key").notNull(),
    keyHint: text("key_hint").notNull(),
    createdAt: text("created_at").notNull().default(isoNow),
    updatedAt: text("updated_at").notNull().default(isoNow),
  },
  (table) => [index("bing_credentials_org_idx").on(table.organizationId)],
);

export const bingConnections = pgTable(
  "bing_connections",
  {
    projectId: text("project_id")
      .primaryKey()
      .references(() => projects.id, { onDelete: "cascade" }),
    credentialId: text("credential_id")
      .notNull()
      .references(() => bingCredentials.id, { onDelete: "cascade" }),
    siteUrl: text("site_url").notNull(),
    syncedAt: text("synced_at"),
    syncError: text("sync_error"),
    createdAt: text("created_at").notNull().default(isoNow),
    updatedAt: text("updated_at").notNull().default(isoNow),
  },
  (table) => [index("bing_connections_credential_idx").on(table.credentialId)],
);

export const bingDailyTotals = pgTable(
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

export const bingDailyTerms = pgTable(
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
    position: real("position").notNull(),
  },
  (table) => [
    primaryKey({
      columns: [table.projectId, table.kind, table.date, table.term],
    }),
  ],
);
