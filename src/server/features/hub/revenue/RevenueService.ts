import { z } from "zod";
import { utcDay, utcDaysBefore } from "../hubDb";
import type { HubRunContext, HubRunResult } from "../types";
import type { RevenueDay } from "./revenueDays";
import {
  RevenueRepository,
  type RevenueProvider,
  type RevenueRow,
} from "./RevenueRepository";

// Seenly growth hub, area E (fork feature, see FORK-CHANGES.md): the run
// every billing connector shares, and the Revenue screen's read. A
// provider only says how to read its days for a range; the first run
// reads a long history, later runs re-read the last week (late payments,
// refunds and restated charts land there).

const BACKFILL_DAYS = 400;
const REFRESH_DAYS = 7;

const stateSchema = z.object({
  backfilled: z.boolean(),
  /** The provider's sandbox: its rows are test data. */
  testData: z.boolean().optional(),
});

/** Whether the provider's stored rows are test data, from its last run;
 *  null before a run recorded it. */
export function revenueTestData(state: unknown): boolean | null {
  return stateSchema.safeParse(state).data?.testData ?? null;
}

/** Reads `from`..today with `read` and replaces the provider's rows for
 *  that range. `testData`: the rows come from the provider's sandbox. */
async function sync(
  ctx: HubRunContext<unknown>,
  provider: RevenueProvider,
  read: (from: string, to: string) => Promise<RevenueDay[]>,
  testData?: boolean,
): Promise<HubRunResult> {
  const backfilled = stateSchema.safeParse(ctx.state).data?.backfilled;
  const span = backfilled ? REFRESH_DAYS : BACKFILL_DAYS;
  const from = utcDaysBefore(ctx.now, span - 1);
  const to = utcDay(ctx.now);
  const days = await read(from, to);
  await RevenueRepository.replaceDays(ctx.project.id, provider, from, to, days);
  await ctx.saveState({ backfilled: true, testData });

  const sum = (pick: (day: RevenueDay) => number) =>
    days.reduce((total, day) => total + pick(day), 0);
  const active = days
    .filter((day) => day.date === to)
    .reduce((total, day) => total + (day.activeSubscriptions ?? 0), 0);
  const parts = [
    `${sum((day) => day.newSubscriptions)} new subscriptions`,
    `${sum((day) => day.newTrials)} trials in ${span} days`,
    `${active} active`,
  ];
  return {
    rowsWritten: days.length,
    dataThrough: to,
    message: parts.join(", "),
  };
}

/** The screen's rows: every provider, the last `days` UTC days. */
async function listRecent(
  projectId: string,
  days: number,
  now = new Date(),
): Promise<{ from: string; to: string; rows: RevenueRow[] }> {
  const from = utcDaysBefore(now, days - 1);
  return {
    from,
    to: utcDay(now),
    rows: await RevenueRepository.listSince(projectId, from),
  };
}

export const RevenueService = { sync, listRecent } as const;
