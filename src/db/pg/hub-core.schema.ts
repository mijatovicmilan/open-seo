import {
  boolean,
  index,
  integer,
  primaryKey,
  pgTable,
  text,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { projects } from "./app.schema";
import { organization } from "./better-auth-schema";
import {
  HUB_CONNECTOR_IDS,
  HUB_CREDENTIAL_PROVIDERS,
  HUB_RUN_STATUSES,
  HUB_RUN_TRIGGERS,
} from "@/shared/hubConnectors";

// Postgres mirror. Column notes: see ../hub-core.schema.ts.
// ============================================================================
// Seenly growth hub, the connector framework (fork feature, see
// FORK-CHANGES.md and docs/maintainers/specs/0023-growth-hub.md). Every hub
// table keys page-level data by (project_id, date, path), with paths from
// src/shared/hubPath.ts.
// ============================================================================

const isoNow = sql`to_char(now() AT TIME ZONE 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')`;

// An API key (or key file) for an external account, stored once per
// organization and reusable by its projects. Encrypted with
// BETTER_AUTH_SECRET like PostHog and Bing keys; only the hint is shown.
// The secret's format belongs to the connectors of that provider (a token,
// or a JSON object when the provider needs several parts).
export const hubCredentials = pgTable(
  "hub_credentials",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    provider: text("provider", { enum: HUB_CREDENTIAL_PROVIDERS }).notNull(),
    encryptedSecret: text("encrypted_secret").notNull(),
    // "abcd": the last four characters of the key, for display.
    hint: text("hint").notNull(),
    createdAt: text("created_at").notNull().default(isoNow),
    updatedAt: text("updated_at").notNull().default(isoNow),
  },
  (table) => [
    index("hub_credentials_org_provider_idx").on(
      table.organizationId,
      table.provider,
    ),
  ],
);

// A connector switched on (or, for one that is on by default, off) for a
// project. Without a row a connector is on only if its definition says
// so. credential_id null means the server's .env key, or no key needed.
// config is the connector's own settings, validated by its Zod schema;
// state is its sync bookkeeping (a cursor, a report request id).
export const hubConnectors = pgTable(
  "hub_connectors",
  {
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    connector: text("connector", { enum: HUB_CONNECTOR_IDS }).notNull(),
    enabled: boolean("enabled").notNull(),
    credentialId: text("credential_id").references(() => hubCredentials.id, {
      onDelete: "set null",
    }),
    config: text("config"),
    state: text("state"),
    createdAt: text("created_at").notNull().default(isoNow),
    updatedAt: text("updated_at").notNull().default(isoNow),
  },
  (table) => [
    primaryKey({ columns: [table.projectId, table.connector] }),
    index("hub_connectors_credential_idx").on(table.credentialId),
  ],
);

// One row per connector run. `tick` is the cadence slot the run belongs to
// ("2026-12-15T10" for an hourly run, "m:2026-12-15T10:31" for a manual
// one), unique per project and connector, so a slot runs once however
// often the cron fires. Freshness is the newest finished_at with status ok.
export const hubRuns = pgTable(
  "hub_runs",
  {
    id: text("id").primaryKey(),
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    connector: text("connector", { enum: HUB_CONNECTOR_IDS }).notNull(),
    tick: text("tick").notNull(),
    trigger: text("trigger", { enum: HUB_RUN_TRIGGERS }).notNull(),
    status: text("status", { enum: HUB_RUN_STATUSES }).notNull(),
    startedAt: text("started_at").notNull(),
    finishedAt: text("finished_at"),
    rowsWritten: integer("rows_written"),
    // The newest day the source had data for (YYYY-MM-DD), when it says.
    dataThrough: text("data_through"),
    // A short summary, or the error a failed run hit.
    message: text("message"),
  },
  (table) => [
    uniqueIndex("hub_runs_slot_idx").on(
      table.projectId,
      table.connector,
      table.tick,
    ),
    index("hub_runs_recent_idx").on(
      table.projectId,
      table.connector,
      table.startedAt,
    ),
  ],
);

// The site's pages. The sitemap connector adds and updates them; other
// sources may add pages they see that no sitemap lists (in_sitemap false).
export const hubSitePages = pgTable(
  "hub_site_pages",
  {
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    path: text("path").notNull(),
    // The full URL as last seen (sitemap <loc>, or the source's URL).
    url: text("url").notNull(),
    inSitemap: boolean("in_sitemap").notNull(),
    // The sitemap's <lastmod>, as given.
    lastmod: text("lastmod"),
    firstSeenAt: text("first_seen_at").notNull(),
    lastSeenAt: text("last_seen_at").notNull(),
    // Set when the page drops out of the sitemap; cleared if it returns.
    removedAt: text("removed_at"),
  },
  (table) => [primaryKey({ columns: [table.projectId, table.path] })],
);
