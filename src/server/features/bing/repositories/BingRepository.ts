import { and, asc, count, eq } from "drizzle-orm";
import { db } from "@/db";
import { bingConnections, bingCredentials, projects } from "@/db/schema";

// Fork addition (FORK-CHANGES.md). Credentials are scoped by
// organization_id and connections by project_id; callers authorize both.

type CredentialRow = typeof bingCredentials.$inferSelect;

async function getConnection(projectId: string) {
  const rows = await db
    .select({
      siteUrl: bingConnections.siteUrl,
      credential: bingCredentials,
    })
    .from(bingConnections)
    .innerJoin(
      bingCredentials,
      eq(bingCredentials.id, bingConnections.credentialId),
    )
    .where(eq(bingConnections.projectId, projectId))
    .limit(1);
  return rows[0] ?? null;
}

async function saveConnection(input: {
  projectId: string;
  credentialId: string;
  siteUrl: string;
}): Promise<void> {
  const values = {
    credentialId: input.credentialId,
    siteUrl: input.siteUrl,
    updatedAt: new Date().toISOString(),
  };
  await db
    .insert(bingConnections)
    .values({ projectId: input.projectId, ...values })
    .onConflictDoUpdate({ target: bingConnections.projectId, set: values });
}

async function deleteConnection(projectId: string): Promise<void> {
  await db
    .delete(bingConnections)
    .where(eq(bingConnections.projectId, projectId));
}

async function getCredential(
  organizationId: string,
  credentialId: string,
): Promise<CredentialRow | null> {
  const rows = await db
    .select()
    .from(bingCredentials)
    .where(
      and(
        eq(bingCredentials.organizationId, organizationId),
        eq(bingCredentials.id, credentialId),
      ),
    )
    .limit(1);
  return rows[0] ?? null;
}

/** The organization's keys (still encrypted), with how many of its
 *  projects use each. */
async function listCredentials(organizationId: string) {
  const [credentials, usage] = await Promise.all([
    db
      .select()
      .from(bingCredentials)
      .where(eq(bingCredentials.organizationId, organizationId))
      .orderBy(asc(bingCredentials.createdAt)),
    db
      .select({
        credentialId: bingConnections.credentialId,
        projects: count(),
      })
      .from(bingConnections)
      .innerJoin(projects, eq(projects.id, bingConnections.projectId))
      .where(eq(projects.organizationId, organizationId))
      .groupBy(bingConnections.credentialId),
  ]);
  return credentials.map((credential) => ({
    ...credential,
    projectCount:
      usage.find((row) => row.credentialId === credential.id)?.projects ?? 0,
  }));
}

async function insertCredential(input: {
  organizationId: string;
  encryptedKey: string;
  keyHint: string;
}): Promise<string> {
  const id = crypto.randomUUID();
  await db.insert(bingCredentials).values({ id, ...input });
  return id;
}

async function updateCredentialKey(input: {
  organizationId: string;
  credentialId: string;
  encryptedKey: string;
  keyHint: string;
}): Promise<void> {
  await db
    .update(bingCredentials)
    .set({
      encryptedKey: input.encryptedKey,
      keyHint: input.keyHint,
      updatedAt: new Date().toISOString(),
    })
    .where(
      and(
        eq(bingCredentials.organizationId, input.organizationId),
        eq(bingCredentials.id, input.credentialId),
      ),
    );
}

async function deleteCredential(
  organizationId: string,
  credentialId: string,
): Promise<void> {
  await db
    .delete(bingCredentials)
    .where(
      and(
        eq(bingCredentials.organizationId, organizationId),
        eq(bingCredentials.id, credentialId),
      ),
    );
}

export const BingRepository = {
  getConnection,
  saveConnection,
  deleteConnection,
  getCredential,
  listCredentials,
  insertCredential,
  updateCredentialKey,
  deleteCredential,
};
