import { z } from "zod";

// Fork addition (FORK-CHANGES.md): reads Bing Webmaster Tools over its JSON
// API (api.svc/json, the protocol Bing kept when it retired SOAP and POX on
// 2026-08-31). The API key goes in the query string, as Bing requires, so
// request URLs are never logged and errors never carry them. Keys are passed
// in by the caller, decrypted from the database.

const API_ROOT = "https://ssl.bing.com/webmaster/api.svc/json";
const REQUEST_TIMEOUT_MS = 30_000;

/** Bing's ApiErrorCode values this app explains. */
export const BING_ERROR = {
  invalidApiKey: 3,
  throttleUser: 4,
  throttleHost: 5,
  userBlocked: 6,
  notAuthorized: 14,
} as const;

export class BingApiError extends Error {
  constructor(
    public readonly status: number,
    /** Bing's ErrorCode, or null when Bing sent none (outage, timeout). */
    public readonly code: number | null,
    message: string,
  ) {
    super(message);
    this.name = "BingApiError";
  }
}

const errorBodySchema = z.object({
  ErrorCode: z.number(),
  Message: z.string().nullish(),
});

const siteSchema = z.object({ Url: z.string(), IsVerified: z.boolean() });

// "/Date(1316156400000-0700)/": milliseconds since the epoch, then the
// offset of the zone Bing counted the day in.
const bingDateSchema = z.string();

const trafficRowSchema = z.object({
  Date: bingDateSchema,
  Clicks: z.number(),
  Impressions: z.number(),
});

// Query and page rows share one shape; for pages, Query holds the URL.
const termRowSchema = trafficRowSchema.extend({
  Query: z.string(),
  AvgClickPosition: z.number(),
  AvgImpressionPosition: z.number(),
});

type BingSite = { url: string; verified: boolean };
type BingTrafficRow = {
  date: string;
  clicks: number;
  impressions: number;
};
type BingTermRow = BingTrafficRow & {
  term: string;
  avgImpressionPosition: number;
};

/** The day a Bing date stands for, YYYY-MM-DD in the zone Bing gave, or
 *  null for Bing's empty date. */
function bingDay(value: string): string | null {
  const match = /^\/Date\((-?\d+)(?:([+-])(\d{2})(\d{2}))?\)\/$/.exec(value);
  if (!match || match[1].startsWith("-")) return null;
  const [, ms, sign, hours = "0", minutes = "0"] = match;
  const offsetMinutes =
    (sign === "-" ? -1 : 1) * (Number(hours) * 60 + Number(minutes));
  return new Date(Number(ms) + offsetMinutes * 60_000)
    .toISOString()
    .slice(0, 10);
}

async function call(
  apiKey: string,
  method: string,
  params: Record<string, string> = {},
): Promise<unknown[]> {
  const url = new URL(`${API_ROOT}/${method}`);
  for (const [name, value] of Object.entries(params)) {
    url.searchParams.set(name, value);
  }
  url.searchParams.set("apikey", apiKey.trim());
  let response: Response;
  try {
    response = await fetch(url, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch {
    // Dropped on purpose: fetch errors can carry the URL, and the key is in it.
    throw new BingApiError(503, null, "Bing did not answer.");
  }
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const error = errorBodySchema.safeParse(body);
    throw new BingApiError(
      response.status,
      error.success ? error.data.ErrorCode : null,
      error.success
        ? (error.data.Message ?? "").replace(/^ERROR!+\s*/, "") ||
            `Bing error ${error.data.ErrorCode}`
        : `Bing answered ${response.status}.`,
    );
  }
  const parsed = z
    .object({ d: z.array(z.unknown()).nullable() })
    .safeParse(body);
  if (!parsed.success) {
    throw new BingApiError(502, null, "Bing sent an unexpected answer.");
  }
  return parsed.data.d ?? [];
}

/** Every site the key's Bing user has added, verified or not. */
export async function listBingSites(apiKey: string): Promise<BingSite[]> {
  const rows = z.array(siteSchema).parse(await call(apiKey, "GetUserSites"));
  return rows.map((row) => ({ url: row.Url, verified: row.IsVerified }));
}

/** Site clicks and impressions per day (all of Bing's verticals). */
export async function getBingTraffic(
  apiKey: string,
  siteUrl: string,
): Promise<BingTrafficRow[]> {
  const rows = z
    .array(trafficRowSchema)
    .parse(await call(apiKey, "GetRankAndTrafficStats", { siteUrl }));
  return rows.flatMap((row) => {
    const date = bingDay(row.Date);
    return date
      ? [{ date, clicks: row.Clicks, impressions: row.Impressions }]
      : [];
  });
}

/** Bing's top queries or top pages, one row per term and reported date. */
export async function getBingTermStats(
  apiKey: string,
  siteUrl: string,
  kind: "query" | "page",
): Promise<BingTermRow[]> {
  const rows = z.array(termRowSchema).parse(
    await call(apiKey, kind === "query" ? "GetQueryStats" : "GetPageStats", {
      siteUrl,
    }),
  );
  return rows.flatMap((row) => {
    const date = bingDay(row.Date);
    return date
      ? [
          {
            date,
            term: row.Query,
            clicks: row.Clicks,
            impressions: row.Impressions,
            avgImpressionPosition: row.AvgImpressionPosition,
          },
        ]
      : [];
  });
}

/** "…abcd": enough to tell keys apart, never enough to use one. */
export function bingKeyHint(apiKey: string): string {
  return `…${apiKey.trim().slice(-4)}`;
}
