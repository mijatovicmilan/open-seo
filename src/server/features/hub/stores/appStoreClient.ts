import { z } from "zod";
import { secretFields } from "../services/hubKeys";
import { HubSetupError } from "../types";
import { signJwt } from "./signJwt";

// Seenly growth hub, Stores (fork feature, see FORK-CHANGES.md): the App
// Store Connect Analytics Reports API. Reads, plus one write: the ongoing
// report request an app needs before Apple produces its daily reports.

const API = "https://api.appstoreconnect.apple.com";

export type AppStoreKey = {
  keyId: string;
  issuerId: string;
  privateKey: string;
};

export function appStoreKey(secret: string | null): AppStoreKey {
  const fields = secret ? secretFields(secret) : {};
  const { keyId, issuerId, privateKey } = fields;
  if (!keyId || !issuerId || !privateKey) {
    throw new HubSetupError(
      "The App Store Connect key needs its key ID, issuer ID and private key.",
    );
  }
  return { keyId, issuerId, privateKey };
}

/** A token for one run (Apple allows at most 20 minutes). */
export async function appStoreToken(key: AppStoreKey, now: Date) {
  const iat = Math.floor(now.getTime() / 1000);
  return signJwt(
    "ES256",
    key.privateKey,
    { kid: key.keyId },
    { iss: key.issuerId, iat, exp: iat + 15 * 60, aud: "appstoreconnect-v1" },
  );
}

const errorBody = z.object({
  errors: z.array(z.object({ detail: z.string().optional() })).optional(),
});

/** `forbidden` replaces the 403 message where the usual role advice does
 *  not fit. Apple's own detail is added to it. */
async function failure(
  response: Response,
  what: string,
  forbidden?: string,
): Promise<never> {
  const parsed = errorBody.safeParse(await response.json().catch(() => null));
  const detail = parsed.success ? parsed.data.errors?.[0]?.detail : undefined;
  if (response.status === 401) {
    throw new HubSetupError(
      "App Store Connect refused the key: check the key ID, issuer ID and private key.",
    );
  }
  if (response.status === 403) {
    const advice =
      forbidden ??
      `App Store Connect does not let this key ${what}. Give the key the Admin or Sales and Reports role.`;
    throw new HubSetupError(detail ? `${advice} (Apple: ${detail})` : advice);
  }
  if (response.status === 404) {
    throw new HubSetupError(
      `App Store Connect found nothing to ${what}: check the Apple app ID.`,
    );
  }
  throw new Error(
    `App Store Connect answered ${response.status} to ${what}${detail ? `: ${detail}` : ""}`,
  );
}

async function get(token: string, pathOrUrl: string, what: string) {
  const url = pathOrUrl.startsWith("https://")
    ? pathOrUrl
    : `${API}${pathOrUrl}`;
  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!response.ok) await failure(response, what);
  const body: unknown = await response.json();
  return body;
}

const page = <T extends z.ZodType>(item: T) =>
  z.object({
    data: z.array(item),
    links: z.object({ next: z.string().optional() }).optional(),
  });

/** Every item of a paged list. */
async function getAll<T extends z.ZodType>(
  token: string,
  path: string,
  item: T,
  what: string,
): Promise<z.infer<T>[]> {
  const out: z.infer<T>[] = [];
  let next: string | undefined = path;
  for (let pages = 0; next && pages < 20; pages++) {
    const body = page(item).parse(await get(token, next, what));
    out.push(...body.data);
    next = body.links?.next;
  }
  return out;
}

const requestItem = z.object({
  id: z.string(),
  attributes: z.object({
    accessType: z.string(),
    stoppedDueToInactivity: z.boolean().nullish(),
  }),
});

export async function checkApp(token: string, appId: string) {
  await get(token, `/v1/apps/${appId}?fields[apps]=bundleId`, "read the app");
}

export async function listReportRequests(token: string, appId: string) {
  return getAll(
    token,
    `/v1/apps/${appId}/analyticsReportRequests?limit=200`,
    requestItem,
    "read the app's analytics report requests",
  );
}

/** The one write: asks Apple to produce this app's reports every day. */
export async function createOngoingRequest(token: string, appId: string) {
  const response = await fetch(`${API}/v1/analyticsReportRequests`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      data: {
        type: "analyticsReportRequests",
        attributes: { accessType: "ONGOING" },
        relationships: { app: { data: { type: "apps", id: appId } } },
      },
    }),
  });
  if (!response.ok) {
    await failure(
      response,
      "request analytics reports",
      "App Store Connect refused to start this app's daily analytics reports with this key. Starting them is a one-time step that needs a team key with the Admin role; reading them later does not.",
    );
  }
  return z.object({ data: requestItem }).parse(await response.json()).data.id;
}

export async function listReports(token: string, requestId: string) {
  return getAll(
    token,
    `/v1/analyticsReportRequests/${requestId}/reports?limit=200`,
    z.object({ id: z.string(), attributes: z.object({ name: z.string() }) }),
    "list the analytics reports",
  );
}

export async function listDailyInstances(token: string, reportId: string) {
  return getAll(
    token,
    `/v1/analyticsReports/${reportId}/instances?filter[granularity]=DAILY&limit=200`,
    z.object({
      id: z.string(),
      attributes: z.object({ processingDate: z.string() }),
    }),
    "list the report's days",
  );
}

/** One report day's text: its segments, unzipped and joined. */
export async function downloadInstance(token: string, instanceId: string) {
  const segments = await getAll(
    token,
    `/v1/analyticsReportInstances/${instanceId}/segments?limit=200`,
    z.object({ id: z.string(), attributes: z.object({ url: z.string() }) }),
    "list the report's files",
  );
  const texts: string[] = [];
  for (const segment of segments) {
    // A pre-signed link: no Authorization header.
    const response = await fetch(segment.attributes.url);
    if (!response.ok) {
      throw new Error(`An App Store report file answered ${response.status}.`);
    }
    texts.push(await gunzipText(new Uint8Array(await response.arrayBuffer())));
  }
  return texts;
}

/** The files are gzip; a server that sends them with Content-Encoding has
 *  already had them unzipped by fetch, so check the magic bytes. */
async function gunzipText(bytes: Uint8Array<ArrayBuffer>): Promise<string> {
  if (bytes[0] !== 0x1f || bytes[1] !== 0x8b) {
    return new TextDecoder().decode(bytes);
  }
  const stream = new Blob([bytes])
    .stream()
    .pipeThrough(new DecompressionStream("gzip"));
  return new Response(stream).text();
}
