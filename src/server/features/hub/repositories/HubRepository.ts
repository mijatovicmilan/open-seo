import { and, asc, count, desc, eq, isNull, lt } from "drizzle-orm";
import { db } from "@/db";
import { hubConnectors, hubCredentials, hubRuns, projects } from "@/db/schema";
import type {
  HubConnectorId,
  HubCredentialProvider,
  HubRunStatus,
  HubRunTrigger,
} from "@/shared/hubConnectors";
import type { HubProject } from "../types";

// Seenly growth hub (fork feature, see FORK-CHANGES.md): connector state,
// stored keys and the run log. Credentials are scoped by organization_id,
// everything else by project_id; callers authorize both.

export type HubConnectorRow = typeof hubConnectors.$inferSelect;
export type HubCredentialRow = typeof hubCredentials.$inferSelect;
export type HubRunRow = typeof hubRuns.$inferSelect;

const projectColumns = {
  id: projects.id,
  organizationId: projects.organizationId,
  name: projects.name,
  domain: projects.domain,
};

async function listActiveProjects(): Promise<HubProject[]> {
  return db
    .select(projectColumns)
    .from(projects)
    .where(isNull(projects.archivedAt))
    .orderBy(asc(projects.createdAt));
}

async function getProject(projectId: string): Promise<HubProject | null> {
  const rows = await db
    .select(projectColumns)
    .from(projects)
    .where(eq(projects.id, projectId))
    .limit(1);
  return rows[0] ?? null;
}

async function listConnectorRows(): Promise<HubConnectorRow[]> {
  return db.select().from(hubConnectors);
}

async function listProjectConnectorRows(
  projectId: string,
): Promise<HubConnectorRow[]> {
  return db
    .select()
    .from(hubConnectors)
    .where(eq(hubConnectors.projectId, projectId));
}

async function upsertConnector(input: {
  projectId: string;
  connector: HubConnectorId;
  enabled: boolean;
  credentialId?: string | null;
  config?: string | null;
}): Promise<void> {
  const set = {
    enabled: input.enabled,
    ...(input.credentialId !== undefined
      ? { credentialId: input.credentialId }
      : {}),
    ...(input.config !== undefined ? { config: input.config } : {}),
    updatedAt: new Date().toISOString(),
  };
  await db
    .insert(hubConnectors)
    .values({ projectId: input.projectId, connector: input.connector, ...set })
    .onConflictDoUpdate({
      target: [hubConnectors.projectId, hubConnectors.connector],
      set,
    });
}

/** Stores a connector's bookkeeping; creates its row (enabled) for a
 *  connector that runs by default without one. */
async function saveState(
  projectId: string,
  connector: HubConnectorId,
  state: string | null,
): Promise<void> {
  const updatedAt = new Date().toISOString();
  await db
    .insert(hubConnectors)
    .values({ projectId, connector, enabled: true, state, updatedAt })
    .onConflictDoUpdate({
      target: [hubConnectors.projectId, hubConnectors.connector],
      set: { state, updatedAt },
    });
}

/** The organization's stored keys of one provider (still encrypted), with
 *  how many of its projects use each. */
async function listCredentials(
  organizationId: string,
  provider: HubCredentialProvider,
) {
  const [rows, usage] = await Promise.all([
    db
      .select()
      .from(hubCredentials)
      .where(
        and(
          eq(hubCredentials.organizationId, organizationId),
          eq(hubCredentials.provider, provider),
        ),
      )
      .orderBy(asc(hubCredentials.createdAt)),
    db
      .select({ credentialId: hubConnectors.credentialId, projects: count() })
      .from(hubConnectors)
      .innerJoin(projects, eq(projects.id, hubConnectors.projectId))
      .where(
        and(
          eq(projects.organizationId, organizationId),
          eq(hubConnectors.enabled, true),
        ),
      )
      .groupBy(hubConnectors.credentialId),
  ]);
  return rows.map((row) => ({
    ...row,
    projectCount: Number(
      usage.find((entry) => entry.credentialId === row.id)?.projects ?? 0,
    ),
  }));
}

async function getCredential(
  organizationId: string,
  credentialId: string,
): Promise<HubCredentialRow | null> {
  const rows = await db
    .select()
    .from(hubCredentials)
    .where(
      and(
        eq(hubCredentials.organizationId, organizationId),
        eq(hubCredentials.id, credentialId),
      ),
    )
    .limit(1);
  return rows[0] ?? null;
}

async function insertCredential(input: {
  organizationId: string;
  provider: HubCredentialProvider;
  encryptedSecret: string;
  hint: string;
}): Promise<string> {
  const id = crypto.randomUUID();
  await db.insert(hubCredentials).values({ id, ...input });
  return id;
}

/** Starts a run in its slot. False when the slot already has a run, which
 *  is what makes the runner idempotent per project, connector and tick. */
async function claimRun(input: {
  id: string;
  projectId: string;
  connector: HubConnectorId;
  tick: string;
  trigger: HubRunTrigger;
  startedAt: string;
}): Promise<boolean> {
  const rows = await db
    .insert(hubRuns)
    .values({ ...input, status: "running" })
    .onConflictDoNothing()
    .returning({ id: hubRuns.id });
  return rows.length > 0;
}

async function finishRun(
  id: string,
  result: {
    status: Exclude<HubRunStatus, "running">;
    rowsWritten?: number | null;
    dataThrough?: string | null;
    message?: string | null;
  },
): Promise<void> {
  await db
    .update(hubRuns)
    .set({
      status: result.status,
      finishedAt: new Date().toISOString(),
      rowsWritten: result.rowsWritten ?? null,
      dataThrough: result.dataThrough ?? null,
      message: result.message ?? null,
    })
    .where(eq(hubRuns.id, id));
}

async function latestRun(
  projectId: string,
  connector: HubConnectorId,
  status?: HubRunStatus,
): Promise<HubRunRow | null> {
  const rows = await db
    .select()
    .from(hubRuns)
    .where(
      and(
        eq(hubRuns.projectId, projectId),
        eq(hubRuns.connector, connector),
        status ? eq(hubRuns.status, status) : undefined,
      ),
    )
    .orderBy(desc(hubRuns.startedAt))
    .limit(1);
  return rows[0] ?? null;
}

/** Drops run log rows older than `before` (ISO). */
async function pruneRuns(before: string): Promise<void> {
  await db.delete(hubRuns).where(lt(hubRuns.startedAt, before));
}

export const HubRepository = {
  listActiveProjects,
  getProject,
  listConnectorRows,
  listProjectConnectorRows,
  upsertConnector,
  saveState,
  listCredentials,
  getCredential,
  insertCredential,
  claimRun,
  finishRun,
  latestRun,
  pruneRuns,
} as const;
