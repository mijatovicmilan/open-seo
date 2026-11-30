import { index, sqliteTable, text } from "drizzle-orm/sqlite-core";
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
    createdAt: text("created_at").notNull().default(isoNow),
    updatedAt: text("updated_at").notNull().default(isoNow),
  },
  (table) => [index("bing_connections_credential_idx").on(table.credentialId)],
);
