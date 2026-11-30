import { sort } from "remeda";
import { safeHostname } from "@/shared/safe-url";
import {
  BING_ERROR,
  BingApiError,
  bingKeyHint,
  getBingTermStats,
  getBingTraffic,
  listBingSites,
} from "@/server/lib/bingClient";
import {
  decryptSecret,
  encryptSecret,
  SecretKeyMissingError,
} from "@/server/lib/secretBox";
import { BingRepository } from "@/server/features/bing/repositories/BingRepository";
import { BingSyncService } from "@/server/features/bing/services/BingSyncService";

// Fork addition (FORK-CHANGES.md): connecting a project to Bing Webmaster
// Tools. A key is stored once per organization, encrypted, and can serve
// any of its projects; the UI only ever sees its hint ("…abcd").

export class BingSetupError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "BingSetupError";
  }
}

/** Where the key for a request comes from: pasted now, one the
 *  organization already stored, or the one the project uses. */
type KeyRef =
  | { kind: "new"; apiKey: string }
  | { kind: "existing"; id: string }
  | { kind: "project" };

function explain(error: unknown): never {
  if (error instanceof BingSetupError) throw error;
  if (error instanceof SecretKeyMissingError) {
    throw new BingSetupError(
      "The server needs BETTER_AUTH_SECRET in .env to store API keys encrypted.",
    );
  }
  if (error instanceof BingApiError) {
    switch (error.code) {
      case BING_ERROR.invalidApiKey:
        throw new BingSetupError(
          "Bing rejected this key. Copy it again from Bing Webmaster Tools → Settings → API access.",
        );
      case BING_ERROR.notAuthorized:
        throw new BingSetupError(
          "This key's Bing account can't read that site. Verify the site in Bing Webmaster Tools with the account the key belongs to.",
        );
      case BING_ERROR.throttleUser:
      case BING_ERROR.throttleHost:
        throw new BingSetupError(
          "Bing is limiting requests for this key. Try again in a few minutes.",
        );
      case BING_ERROR.userBlocked:
        throw new BingSetupError("Bing has blocked this key's account.");
      default:
        throw new BingSetupError(
          error.code === null
            ? `Bing could not be reached (${error.message}). Try again shortly.`
            : `Bing refused the request: ${error.message}`,
        );
    }
  }
  throw error;
}

async function decrypt(row: { encryptedKey: string }): Promise<string> {
  try {
    return await decryptSecret(row.encryptedKey);
  } catch (error) {
    if (error instanceof SecretKeyMissingError) throw error;
    throw new BingSetupError(
      "The stored key can no longer be decrypted (the server secret changed). Replace the key.",
    );
  }
}

async function resolveKey(
  organizationId: string,
  projectId: string,
  ref: KeyRef,
): Promise<{ apiKey: string; storedId: string | null }> {
  if (ref.kind === "new") return { apiKey: ref.apiKey.trim(), storedId: null };
  const row =
    ref.kind === "existing"
      ? await BingRepository.getCredential(organizationId, ref.id)
      : (await BingRepository.getConnection(projectId))?.credential;
  if (!row || row.organizationId !== organizationId) {
    throw new BingSetupError("That Bing key is no longer stored.");
  }
  return { apiKey: await decrypt(row), storedId: row.id };
}

/** Sites the key can read, verified first, the project's own site marked. */
async function listSites(
  organizationId: string,
  projectId: string,
  projectDomain: string | null,
  ref: KeyRef,
) {
  try {
    const { apiKey } = await resolveKey(organizationId, projectId, ref);
    const domain = projectDomain?.replace(/^www\./, "") ?? null;
    const sites = await listBingSites(apiKey);
    return sort(
      sites.map((site) => ({
        url: site.url,
        verified: site.verified,
        matchesProject: domain !== null && safeHostname(site.url) === domain,
      })),
      (a, b) =>
        Number(b.verified) - Number(a.verified) ||
        Number(b.matchesProject) - Number(a.matchesProject) ||
        a.url.localeCompare(b.url),
    );
  } catch (error) {
    explain(error);
  }
}

async function getView(projectId: string, organizationId: string) {
  const [connection, credentials] = await Promise.all([
    BingRepository.getConnection(projectId),
    BingRepository.listCredentials(organizationId),
  ]);
  const used = credentials.find((row) => row.id === connection?.credential.id);
  return {
    connection:
      connection && used
        ? {
            siteUrl: connection.siteUrl,
            keyHint: used.keyHint,
            projectCount: used.projectCount,
          }
        : null,
    savedKeys: credentials.map((row) => ({
      id: row.id,
      hint: row.keyHint,
      projectCount: row.projectCount,
    })),
  };
}

/** Store a key once per organization: the same key pasted again reuses
 *  its row. */
async function storeKey(
  organizationId: string,
  apiKey: string,
): Promise<string> {
  const hint = bingKeyHint(apiKey);
  for (const row of await BingRepository.listCredentials(organizationId)) {
    if (row.keyHint !== hint) continue;
    const existing = await decryptSecret(row.encryptedKey).catch(() => null);
    if (existing === apiKey) return row.id;
  }
  return BingRepository.insertCredential({
    organizationId,
    encryptedKey: await encryptSecret(apiKey),
    keyHint: hint,
  });
}

async function requireVerifiedSite(apiKey: string, siteUrl: string) {
  const site = (await listBingSites(apiKey)).find(
    (candidate) => candidate.url === siteUrl,
  );
  if (!site) {
    throw new BingSetupError(
      `${siteUrl} is not in this key's Bing Webmaster Tools account.`,
    );
  }
  if (!site.verified) {
    throw new BingSetupError(
      `${siteUrl} is added in Bing Webmaster Tools but not verified yet. Verify it there (importing it from Google Search Console is the quickest way), then connect.`,
    );
  }
}

/** Connect the project to one of the key's verified sites; the key is
 *  stored encrypted. */
async function connect(input: {
  organizationId: string;
  projectId: string;
  key: KeyRef;
  siteUrl: string;
}) {
  try {
    const { apiKey, storedId } = await resolveKey(
      input.organizationId,
      input.projectId,
      input.key,
    );
    await requireVerifiedSite(apiKey, input.siteUrl);
    // Another site's stored numbers go with its old connection.
    const previous = await BingRepository.getConnection(input.projectId);
    if (previous && previous.siteUrl !== input.siteUrl) {
      await BingRepository.deleteConnection(input.projectId);
    }
    await BingRepository.saveConnection({
      projectId: input.projectId,
      credentialId: storedId ?? (await storeKey(input.organizationId, apiKey)),
      siteUrl: input.siteUrl,
    });
  } catch (error) {
    explain(error);
  }
  await BingSyncService.syncProject(input.projectId);
  return getView(input.projectId, input.organizationId);
}

/** Replace the project's stored key (a regenerated key): every project
 *  that shares it switches. The new key must read this project's site. */
async function replaceKey(input: {
  organizationId: string;
  projectId: string;
  apiKey: string;
}) {
  const connection = await BingRepository.getConnection(input.projectId);
  if (
    !connection ||
    connection.credential.organizationId !== input.organizationId
  ) {
    throw new BingSetupError("This project is not connected to Bing.");
  }
  const apiKey = input.apiKey.trim();
  try {
    await requireVerifiedSite(apiKey, connection.siteUrl);
    await BingRepository.updateCredentialKey({
      organizationId: input.organizationId,
      credentialId: connection.credential.id,
      encryptedKey: await encryptSecret(apiKey),
      keyHint: bingKeyHint(apiKey),
    });
  } catch (error) {
    explain(error);
  }
  await BingSyncService.syncProject(input.projectId);
  return getView(input.projectId, input.organizationId);
}

/** Disconnect the project; the key is deleted when no other project of
 *  the organization uses it. */
async function disconnect(input: {
  organizationId: string;
  projectId: string;
}) {
  const connection = await BingRepository.getConnection(input.projectId);
  await BingRepository.deleteConnection(input.projectId);
  if (connection) {
    const keys = await BingRepository.listCredentials(input.organizationId);
    const key = keys.find((row) => row.id === connection.credential.id);
    if (key?.projectCount === 0) {
      await BingRepository.deleteCredential(input.organizationId, key.id);
    }
  }
  return getView(input.projectId, input.organizationId);
}

/** Dates Bing reported, and the most common gap between them in days
 *  (1 for daily rows, 7 for weekly ones). */
function dateSpan(dates: string[]) {
  const sorted = sort([...new Set(dates)], (a, b) => a.localeCompare(b));
  const gaps = new Map<number, number>();
  for (let i = 1; i < sorted.length; i++) {
    const days = Math.round(
      (Date.parse(sorted[i]) - Date.parse(sorted[i - 1])) / 86_400_000,
    );
    gaps.set(days, (gaps.get(days) ?? 0) + 1);
  }
  const stepDays =
    sort([...gaps], (a, b) => b[1] - a[1] || a[0] - b[0])[0]?.[0] ?? null;
  return {
    dates: sorted.length,
    first: sorted[0] ?? null,
    last: sorted.at(-1) ?? null,
    stepDays,
  };
}

function totals(rows: { clicks: number; impressions: number }[]) {
  return {
    clicks: rows.reduce((total, row) => total + row.clicks, 0),
    impressions: rows.reduce((total, row) => total + row.impressions, 0),
  };
}

function termSpan(rows: { date: string; term: string }[]) {
  return {
    ...dateSpan(rows.map((row) => row.date)),
    distinct: new Set(rows.map((row) => row.term)).size,
  };
}

/** What Bing holds for the connected site: how far back each report goes
 *  and how often it has a row. */
async function getDataSummary(input: {
  organizationId: string;
  projectId: string;
}) {
  try {
    const connection = await BingRepository.getConnection(input.projectId);
    if (
      !connection ||
      connection.credential.organizationId !== input.organizationId
    ) {
      throw new BingSetupError("This project is not connected to Bing.");
    }
    const apiKey = await decrypt(connection.credential);
    const [traffic, queries, pages] = await Promise.all([
      getBingTraffic(apiKey, connection.siteUrl),
      getBingTermStats(apiKey, connection.siteUrl, "query"),
      getBingTermStats(apiKey, connection.siteUrl, "page"),
    ]);
    return {
      traffic: {
        ...dateSpan(traffic.map((row) => row.date)),
        ...totals(traffic),
      },
      queries: termSpan(queries),
      pages: termSpan(pages),
    };
  } catch (error) {
    explain(error);
  }
}

export const BingService = {
  getView,
  listSites,
  connect,
  replaceKey,
  disconnect,
  getDataSummary,
};
