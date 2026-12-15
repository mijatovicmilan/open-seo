import { z } from "zod";
import { HubSetupError } from "../types";
import type { RevenueFacts } from "./revenueDays";

// Seenly growth hub, area E (fork feature, see FORK-CHANGES.md): reads a
// Paddle Billing account. GET requests only: subscriptions, completed
// transactions and approved refunds, page by page. Nothing is created or
// changed. The key is passed in and never logged.

const BASES = {
  sandbox: "https://sandbox-api.paddle.com",
  live: "https://api.paddle.com",
} as const;
export type PaddleEnvironment = keyof typeof BASES;

const TIMEOUT_MS = 30_000;
// 200 subscriptions, 30 transactions, 50 adjustments a page: enough for
// tens of thousands of records before a run stops reading.
const MAX_PAGES = 200;

/** Paddle's keys say which environment they belong to; older keys don't,
 *  so the connector's setting decides for them. */
export function paddleEnvironment(
  apiKey: string,
  fallback: PaddleEnvironment,
): PaddleEnvironment {
  if (apiKey.startsWith("pdl_live_")) return "live";
  if (apiKey.startsWith("pdl_sdbx_")) return "sandbox";
  return fallback;
}

const pageSchema = z.object({
  data: z.array(z.unknown()),
  meta: z.object({
    pagination: z
      .object({ next: z.string().nullish(), has_more: z.boolean() })
      .nullish(),
  }),
});

const errorSchema = z.object({
  error: z.object({ code: z.string(), detail: z.string().nullish() }),
});

async function get(
  base: string,
  apiKey: string,
  url: string,
): Promise<z.infer<typeof pageSchema>> {
  let response: Response;
  try {
    response = await fetch(url, {
      headers: { Authorization: `Bearer ${apiKey.trim()}` },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch {
    throw new HubSetupError(`Paddle did not answer (${new URL(base).host}).`);
  }
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const error = errorSchema.safeParse(body);
    const code = error.success ? error.data.error.code : null;
    if (response.status === 401 || response.status === 403) {
      throw new HubSetupError(
        code === "forbidden"
          ? "The Paddle API key can't read this. Give it read access to subscriptions, transactions and adjustments."
          : `Paddle refused the API key (${base.includes("sandbox") ? "sandbox" : "live"}). Check the key and the environment.`,
      );
    }
    if (response.status === 429) {
      throw new HubSetupError("Paddle is rate limiting; the next run retries.");
    }
    throw new Error(
      `Paddle answered ${response.status}${code ? ` ${code}` : ""}.`,
    );
  }
  const parsed = pageSchema.safeParse(body);
  if (!parsed.success) throw new Error("Paddle answered in an unknown shape.");
  return parsed.data;
}

/** Every item of a list, following Paddle's `next` links (only on the same
 *  API host). */
async function listAll<T>(
  base: string,
  apiKey: string,
  path: string,
  item: z.ZodType<T>,
): Promise<T[]> {
  const out: T[] = [];
  let url: string | null = `${base}${path}`;
  for (let page = 0; url && page < MAX_PAGES; page++) {
    const body = await get(base, apiKey, url);
    for (const entry of body.data) {
      const parsed = item.safeParse(entry);
      if (!parsed.success) throw new Error(`Paddle ${path}: unexpected item.`);
      out.push(parsed.data);
    }
    const next = body.meta.pagination?.has_more
      ? body.meta.pagination.next
      : null;
    url = next?.startsWith(`${base}/`) ? next : null;
  }
  return out;
}

const subscriptionSchema = z.object({
  customer_id: z.string(),
  status: z.string(),
  currency_code: z.string(),
  created_at: z.string(),
  started_at: z.string().nullish(),
  first_billed_at: z.string().nullish(),
  canceled_at: z.string().nullish(),
  paused_at: z.string().nullish(),
  items: z.array(z.object({ trial_dates: z.unknown().nullish() })),
});

const amountsSchema = z.object({ total: z.string(), tax: z.string() });

const transactionSchema = z.object({
  currency_code: z.string(),
  billed_at: z.string().nullish(),
  details: z.object({ totals: amountsSchema }).nullish(),
});

const adjustmentSchema = z.object({
  currency_code: z.string(),
  created_at: z.string(),
  totals: amountsSchema,
});

/** Customer-paid amount without tax, in minor units. */
const net = (totals: z.infer<typeof amountsSchema>) =>
  Number(totals.total) - Number(totals.tax);

/** A cheap read that proves the key works in this environment. */
export async function checkPaddle(
  apiKey: string,
  environment: PaddleEnvironment,
): Promise<void> {
  const base = BASES[environment];
  await get(base, apiKey, `${base}/subscriptions?per_page=1`);
}

/** Every subscription and refund, and the completed transactions billed
 *  since `since` (YYYY-MM-DD, UTC). */
export async function readPaddleFacts(
  apiKey: string,
  environment: PaddleEnvironment,
  since: string,
): Promise<RevenueFacts> {
  const base = BASES[environment];
  const [subscriptions, transactions, adjustments] = await Promise.all([
    listAll(base, apiKey, "/subscriptions?per_page=200", subscriptionSchema),
    listAll(
      base,
      apiKey,
      `/transactions?status=completed&billed_at[GTE]=${since}T00:00:00Z&per_page=30`,
      transactionSchema,
    ),
    listAll(
      base,
      apiKey,
      "/adjustments?action=refund&status=approved&per_page=50",
      adjustmentSchema,
    ),
  ]);
  return {
    subscriptions: subscriptions.map((sub) => ({
      customerId: sub.customer_id,
      currency: sub.currency_code,
      startedAt: sub.started_at ?? sub.created_at,
      // A trial keeps its dates on the items; a subscription never billed
      // was a trial too (a paid one starts with its first charge).
      trial:
        sub.items.some((entry) => entry.trial_dates) || !sub.first_billed_at,
      firstPaidAt: sub.first_billed_at ?? null,
      endedAt:
        sub.canceled_at ??
        (sub.status === "paused" ? (sub.paused_at ?? null) : null),
    })),
    payments: transactions.flatMap((txn) =>
      txn.billed_at && txn.details
        ? [
            {
              at: txn.billed_at,
              currency: txn.currency_code,
              amount: net(txn.details.totals),
            },
          ]
        : [],
    ),
    refunds: adjustments.map((adjustment) => ({
      at: adjustment.created_at,
      currency: adjustment.currency_code,
      amount: net(adjustment.totals),
    })),
  };
}
