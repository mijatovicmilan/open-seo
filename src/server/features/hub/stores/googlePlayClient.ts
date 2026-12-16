import { z } from "zod";
import { HubSetupError } from "../types";
import { signJwt } from "./signJwt";

// Seenly growth hub, Stores (fork feature, see FORK-CHANGES.md): reading
// the Play Console's reports bucket with a service account. Read-only: the
// token asks for devstorage.read_only.

const TOKEN_URL = "https://oauth2.googleapis.com/token";
const STORAGE = "https://storage.googleapis.com/storage/v1";

const serviceAccountSchema = z.object({
  client_email: z.string().min(1),
  private_key: z.string().min(1),
});

export type ServiceAccount = z.infer<typeof serviceAccountSchema>;

export function serviceAccount(secret: string | null): ServiceAccount {
  let json: unknown = null;
  try {
    json = secret ? JSON.parse(secret) : null;
  } catch {
    // Reported below.
  }
  const parsed = serviceAccountSchema.safeParse(json);
  if (!parsed.success) {
    throw new HubSetupError(
      "Paste the service account's whole JSON key (it has client_email and private_key).",
    );
  }
  return parsed.data;
}

/** "gs://pubsite_prod_123/stats/" or "pubsite_prod_123" → the bucket name. */
export function bucketName(value: string): string {
  return (
    value
      .trim()
      .replace(/^gs:\/\//, "")
      .split("/")[0] ?? ""
  );
}

export async function storageToken(account: ServiceAccount, now: Date) {
  const iat = Math.floor(now.getTime() / 1000);
  const assertion = await signJwt(
    "RS256",
    account.private_key,
    {},
    {
      iss: account.client_email,
      scope: "https://www.googleapis.com/auth/devstorage.read_only",
      aud: TOKEN_URL,
      iat,
      exp: iat + 3600,
    },
  );
  const response = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion,
    }),
  });
  const body = z
    .object({ access_token: z.string().optional() })
    .safeParse(await response.json().catch(() => null));
  if (!response.ok || !body.success || !body.data.access_token) {
    throw new HubSetupError(
      "Google refused the service account key: it may have been deleted or disabled.",
    );
  }
  return body.data.access_token;
}

function storageFailure(status: number, bucket: string): Error {
  if (status === 401 || status === 403) {
    return new HubSetupError(
      `The service account cannot read ${bucket} yet. Invite it in Play Console → Users and permissions with access to app reports; a new grant can take up to 24 hours to work.`,
    );
  }
  if (status === 404) {
    return new HubSetupError(
      `There is no bucket ${bucket}: copy the Cloud Storage URI from Play Console → Download reports.`,
    );
  }
  return new Error(`Cloud Storage answered ${status} for ${bucket}.`);
}

/** Object names under `prefix`. */
export async function listObjects(
  token: string,
  bucket: string,
  prefix: string,
): Promise<string[]> {
  const names: string[] = [];
  let pageToken: string | undefined;
  for (let pages = 0; pages < 20; pages++) {
    const query = new URLSearchParams({
      prefix,
      fields: "items(name),nextPageToken",
    });
    if (pageToken) query.set("pageToken", pageToken);
    const response = await fetch(
      `${STORAGE}/b/${encodeURIComponent(bucket)}/o?${query}`,
      { headers: { Authorization: `Bearer ${token}` } },
    );
    if (!response.ok) throw storageFailure(response.status, bucket);
    const body = z
      .object({
        items: z.array(z.object({ name: z.string() })).optional(),
        nextPageToken: z.string().optional(),
      })
      .parse(await response.json());
    names.push(...(body.items ?? []).map((item) => item.name));
    pageToken = body.nextPageToken;
    if (!pageToken) break;
  }
  return names;
}

export async function downloadObject(
  token: string,
  bucket: string,
  name: string,
): Promise<Uint8Array> {
  const response = await fetch(
    `${STORAGE}/b/${encodeURIComponent(bucket)}/o/${encodeURIComponent(name)}?alt=media`,
    { headers: { Authorization: `Bearer ${token}` } },
  );
  if (!response.ok) throw storageFailure(response.status, bucket);
  return new Uint8Array(await response.arrayBuffer());
}
