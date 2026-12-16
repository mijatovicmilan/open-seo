import { z } from "zod";
import { utcDay, utcDaysBefore } from "../hubDb";
import type { HubRunContext, HubRunResult } from "../types";
import type { RevenueDay } from "./revenueDays";
import {
  RevenueRepository,
  type RevenueProvider,
  type RevenueRow,
} from "./RevenueRepository";
import { formatCount } from "@/shared/format";

// Seenly growth hub, area E (fork feature, see FORK-CHANGES.md): the run
// every billing connector shares, and the Revenue screen's read. A
// provider only says how to read its days for a range; the first run
// reads a long history, later runs re-read the last week (late payments,
// refunds and restated charts land there).

const BACKFILL_DAYS = 400;
const REFRESH_DAYS = 7;

const stateSchema = z.object({ backfilled: z.boolean() });

/** Reads `from`..today with `read` and replaces the provider's rows for
 *  that range. */
async function sync(
  ctx: HubRunContext<unknown>,
  provider: RevenueProvider,
  read: (from: string, to: string) => Promise<RevenueDay[]>,
): Promise<HubRunResult> {
  const backfilled = stateSchema.safeParse(ctx.state).data?.backfilled;
  const span = backfilled ? REFRESH_DAYS : BACKFILL_DAYS;
  const from = utcDaysBefore(ctx.now, span - 1);
  const to = utcDay(ctx.now);
  const days = await read(from, to);
  await RevenueRepository.replaceDays(ctx.project.id, provider, from, to, days);
  await ctx.saveState({ backfilled: true });

  const sum = (pick: (day: RevenueDay) => number) =>
    days.reduce((total, day) => total + pick(day), 0);
  const active = days
    .filter((day) => day.date === to)
    .reduce((total, day) => total + (day.activeSubscriptions ?? 0), 0);
  const parts = [
    `${formatCount(sum((day) => day.newSubscriptions))} new subscriptions`,
    `${formatCount(sum((day) => day.newTrials))} trials since ${from}`,
    `${formatCount(active)} active`,
  ];
  return {
    rowsWritten: days.length,
    dataThrough: to,
    message: parts.join(", "),
  };
}

/** The screen's rows: every provider, the last `days` UTC days and the
 *  `days` before them (from `previousFrom`), for the changes. */
async function listRecent(
  projectId: string,
  days: number,
  now = new Date(),
): Promise<{
  previousFrom: string;
  from: string;
  to: string;
  rows: RevenueRow[];
}> {
  const from = utcDaysBefore(now, days - 1);
  const previousFrom = utcDaysBefore(now, 2 * days - 1);
  return {
    previousFrom,
    from,
    to: utcDay(now),
    rows: await RevenueRepository.listSince(projectId, previousFrom),
  };
}

export const RevenueService = { sync, listRecent } as const;
