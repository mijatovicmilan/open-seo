import { z } from "zod";
import { HubSetupError } from "../types";

// Seenly growth hub, Crawlers (fork feature, see FORK-CHANGES.md): the
// read-only Cloudflare calls. Zones are found by name over the REST API;
// request groups come from GraphQL Analytics (httpRequestsAdaptiveGroups),
// whose limits (page size, how far back) are read from the zone's own
// settings node rather than assumed. The token is only ever sent as the
// Authorization header and never logged.

const API = "https://api.cloudflare.com/client/v4";
const TIMEOUT_MS = 30_000;

/** Cloudflare's GraphQL budget (300 queries per 5 minutes) ran out. */
export class CloudflareRateLimitError extends Error {
  constructor() {
    super("Cloudflare's query limit (300 per 5 minutes) was reached.");
    this.name = "CloudflareRateLimitError";
  }
}

function headers(token: string) {
  return {
    Authorization: `Bearer ${token}`,
    "Content-Type": "application/json",
  };
}

const zonesSchema = z.object({
  success: z.boolean(),
  result: z.array(z.object({ id: z.string(), name: z.string() })).nullish(),
  errors: z.array(z.object({ message: z.string() })).nullish(),
});

export type CloudflareZone = { id: string; name: string };

/** The zone serving `host`: the host itself, then each parent domain
 *  (blog.example.com is served by the example.com zone). */
export async function findZone(
  token: string,
  host: string,
): Promise<CloudflareZone> {
  const labels = host.split(".");
  for (let start = 0; labels.length - start >= 2; start += 1) {
    const name = labels.slice(start).join(".");
    const response = await fetch(
      `${API}/zones?name=${encodeURIComponent(name)}`,
      { headers: headers(token), signal: AbortSignal.timeout(TIMEOUT_MS) },
    );
    if (response.status === 401 || response.status === 403) {
      throw new HubSetupError(
        "Cloudflare refused the token. It needs Zone → Zone → Read to find the zone, or enter the Zone ID.",
      );
    }
    if (response.status === 429) throw new CloudflareRateLimitError();
    const body = zonesSchema.parse(await response.json());
    if (!body.success) {
      throw new HubSetupError(
        `Cloudflare: ${body.errors?.[0]?.message ?? "the zone lookup failed"}.`,
      );
    }
    const zone = body.result?.find((entry) => entry.name === name);
    if (zone) return { id: zone.id, name: zone.name };
  }
  throw new HubSetupError(
    `No Cloudflare zone for ${host} is visible to this token. Give it Zone → Read on that zone, or enter the Zone ID.`,
  );
}

const graphqlErrorSchema = z.object({
  message: z.string(),
  extensions: z.object({ code: z.string().optional() }).nullish(),
});

async function graphql(
  token: string,
  query: string,
  variables: Record<string, unknown>,
): Promise<unknown> {
  const response = await fetch(`${API}/graphql`, {
    method: "POST",
    headers: headers(token),
    body: JSON.stringify({ query, variables }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (response.status === 429) throw new CloudflareRateLimitError();
  if (response.status === 400 || response.status === 401) {
    throw new HubSetupError("Cloudflare refused the API token.");
  }
  if (!response.ok) {
    throw new Error(`Cloudflare GraphQL answered ${response.status}.`);
  }
  const body = z
    .object({
      data: z.unknown(),
      errors: z.array(graphqlErrorSchema).nullish(),
    })
    .parse(await response.json());
  const error = body.errors?.[0];
  if (error) {
    const code = error.extensions?.code ?? "";
    if (
      code !== "quota" &&
      /rate|limit|budget/i.test(`${code} ${error.message}`)
    ) {
      throw new CloudflareRateLimitError();
    }
    if (code === "authz") {
      throw new HubSetupError(
        `Cloudflare: ${error.message}. The token needs Zone → Analytics → Read on the zone.`,
      );
    }
    throw new Error(`Cloudflare GraphQL: ${error.message}`);
  }
  return body.data;
}

/** The fields a sync reads; the zone's settings must offer all of them. */
const REQUIRED_FIELDS = [
  "count",
  "dimensions_clientRequestPath",
  "dimensions_userAgent",
  "dimensions_edgeResponseStatus",
  "dimensions_verifiedBotCategory",
] as const;

const settingsSchema = z.object({
  viewer: z.object({
    zones: z.array(
      z.object({
        settings: z.object({
          httpRequestsAdaptiveGroups: z
            .object({
              enabled: z.boolean(),
              maxPageSize: z.number().int().positive(),
              notOlderThan: z.number().int().positive(),
              availableFields: z.array(z.string()),
            })
            .nullable(),
        }),
      }),
    ),
  }),
});

export type AdaptiveLimits = {
  /** Most groups one query returns. */
  maxPageSize: number;
  /** How far back (seconds) the zone may read. */
  notOlderThan: number;
};

export async function readLimits(
  token: string,
  zoneId: string,
): Promise<AdaptiveLimits> {
  const data = settingsSchema.parse(
    await graphql(
      token,
      `
        query ($zoneTag: string) {
          viewer {
            zones(filter: { zoneTag: $zoneTag }) {
              settings {
                httpRequestsAdaptiveGroups {
                  enabled
                  maxPageSize
                  notOlderThan
                  availableFields
                }
              }
            }
          }
        }
      `,
      { zoneTag: zoneId },
    ),
  );
  const node = data.viewer.zones[0]?.settings.httpRequestsAdaptiveGroups;
  if (!node?.enabled) {
    throw new HubSetupError(
      "Cloudflare doesn't offer HTTP request analytics on this zone.",
    );
  }
  const missing = REQUIRED_FIELDS.filter(
    (field) => !node.availableFields.includes(field),
  );
  if (missing.length > 0) {
    throw new HubSetupError(
      `Cloudflare's plan for this zone lacks ${missing.join(", ")}.`,
    );
  }
  return { maxPageSize: node.maxPageSize, notOlderThan: node.notOlderThan };
}

const groupsSchema = z.object({
  viewer: z.object({
    zones: z.array(
      z.object({
        httpRequestsAdaptiveGroups: z.array(
          z.object({
            count: z.number(),
            dimensions: z.object({
              clientRequestPath: z.string(),
              userAgent: z.string(),
              edgeResponseStatus: z.number(),
              verifiedBotCategory: z.string(),
            }),
          }),
        ),
      }),
    ),
  }),
});

export type RequestGroup = z.infer<
  typeof groupsSchema
>["viewer"]["zones"][number]["httpRequestsAdaptiveGroups"][number];

const GROUPS_QUERY = `query ($zoneTag: string, $filter: ZoneHttpRequestsAdaptiveGroupsFilter_InputObject, $limit: uint64!) {
  viewer { zones(filter: { zoneTag: $zoneTag }) {
    httpRequestsAdaptiveGroups(limit: $limit, filter: $filter, orderBy: [count_DESC]) {
      count
      dimensions { clientRequestPath userAgent edgeResponseStatus verifiedBotCategory }
    } } } }`;

/** Request groups (path × user agent × status × verified category) of
 *  visitors' requests to `hosts`, busiest first. `window` is a UTC day or a
 *  datetime range. */
export async function readGroups(input: {
  token: string;
  zoneId: string;
  hosts: string[];
  window: { date: string } | { from: string; to: string };
  limit: number;
}): Promise<RequestGroup[]> {
  const window =
    "date" in input.window
      ? { date: input.window.date }
      : { datetime_geq: input.window.from, datetime_lt: input.window.to };
  const data = groupsSchema.parse(
    await graphql(input.token, GROUPS_QUERY, {
      zoneTag: input.zoneId,
      limit: input.limit,
      filter: {
        ...window,
        // Visitors' requests only: not the zone's own Workers' subrequests.
        requestSource: "eyeball",
        clientRequestHTTPHost_in: input.hosts,
      },
    }),
  );
  return data.viewer.zones[0]?.httpRequestsAdaptiveGroups ?? [];
}
