import { sort } from "remeda";
import { z } from "zod";
import { normalizeHost, normalizePath } from "@/shared/hubPath";
import { utcDay, utcDaysBefore } from "../hubDb";
import { HubSetupError, type HubRunContext, type HubRunResult } from "../types";
import {
  CloudflareRateLimitError,
  findZone,
  readGroups,
  readLimits,
  type AdaptiveLimits,
  type CloudflareZone,
  type RequestGroup,
} from "./cloudflareApi";
import { classifyCrawler, statusClass } from "./crawlerClassify";
import { CrawlersRepository, type CrawlerDailyRow } from "./CrawlersRepository";
import { formatCount } from "@/shared/format";

// Seenly growth hub, Crawlers (fork feature, see FORK-CHANGES.md): one
// Cloudflare sync. Each run re-reads the last three UTC days (today is still
// filling, and Cloudflare's late rows settle within a day), then fills older
// days it has never read, newest first, back to the oldest day the zone's
// plan keeps (31 days on the Free plan), so a new zone is filled in about
// three runs. A day is one query unless it has more groups than a page
// holds; then it is read hour by hour. Every run stays within a query budget
// so a full tick of projects stays under Cloudflare's 300 queries per 5
// minutes.

export type CloudflareConfig = { zoneId?: string };

const RECENT_DAYS = 3;
const MAX_DAYS_PER_RUN = 16;
const MAX_QUERIES_PER_RUN = 40;
const MAX_PATH_LENGTH = 1024;

export const crawlerStateSchema = z
  .object({
    zone: z
      .object({ host: z.string(), id: z.string(), name: z.string() })
      .optional(),
    /** Days read once they were final (two days old or more). */
    readDays: z.array(z.string()).optional(),
    /** Older days the zone keeps that no run has read yet. */
    olderDaysLeft: z.number().optional(),
  })
  .catch({});

type CrawlerState = z.infer<typeof crawlerStateSchema>;

/** The days a run reads, newest first: the recent ones always, then days
 *  never read, back to the first whole day the zone still keeps. */
function planDays(
  now: Date,
  notOlderThanSeconds: number,
  readDays: readonly string[],
): { days: string[]; earliest: string; pending: number } {
  const cutoff = now.getTime() - notOlderThanSeconds * 1000;
  let earliest = utcDay(new Date(cutoff));
  if (Date.parse(`${earliest}T00:00:00Z`) < cutoff) {
    earliest = utcDay(new Date(cutoff + 86_400_000));
  }
  const done = new Set(readDays);
  const wanted: string[] = [];
  for (let back = 0; ; back += 1) {
    const day = utcDaysBefore(now, back);
    if (day < earliest) break;
    if (back < RECENT_DAYS || !done.has(day)) wanted.push(day);
  }
  const days = wanted.slice(0, MAX_DAYS_PER_RUN);
  return { days, earliest, pending: wanted.length - days.length };
}

/** Crawler rows of one day's request groups: browsers dropped, paths
 *  normalized, groups that land on the same row summed. */
function crawlerRows(
  projectId: string,
  date: string,
  groups: readonly RequestGroup[],
): CrawlerDailyRow[] {
  const rows = new Map<string, CrawlerDailyRow>();
  for (const group of groups) {
    const { dimensions } = group;
    const crawler = classifyCrawler(
      dimensions.userAgent,
      dimensions.verifiedBotCategory,
    );
    const path = normalizePath(dimensions.clientRequestPath);
    const status = statusClass(dimensions.edgeResponseStatus);
    if (!crawler || !path || path.length > MAX_PATH_LENGTH || !status) {
      continue;
    }
    const key = [path, crawler.bot, crawler.verified, status].join("\u0000");
    const row = rows.get(key);
    if (row) {
      row.requests += group.count;
      continue;
    }
    rows.set(key, {
      projectId,
      date,
      path,
      bot: crawler.bot,
      operator: crawler.operator,
      botRole: crawler.role,
      verified: crawler.verified,
      statusClass: status,
      requests: group.count,
    });
  }
  return [...rows.values()];
}

type Budget = { left: number };

/** One UTC day's groups; hour by hour when the day overflows a page.
 *  Null when the budget can't cover it. */
async function readDay(input: {
  token: string;
  zoneId: string;
  hosts: string[];
  day: string;
  limits: AdaptiveLimits;
  now: Date;
  budget: Budget;
}): Promise<{ groups: RequestGroup[]; trimmed: boolean } | null> {
  const { budget, limits } = input;
  if (budget.left < 1) return null;
  const read = (window: { date: string } | { from: string; to: string }) => {
    budget.left -= 1;
    return readGroups({
      token: input.token,
      zoneId: input.zoneId,
      hosts: input.hosts,
      window,
      limit: limits.maxPageSize,
    });
  };
  const whole = await read({ date: input.day });
  if (whole.length < limits.maxPageSize) {
    return { groups: whole, trimmed: false };
  }
  const start = Date.parse(`${input.day}T00:00:00Z`);
  const hours = Array.from({ length: 24 }, (_, hour) => start + hour * 3.6e6)
    .filter((from) => from <= input.now.getTime())
    .map((from) => ({
      from: new Date(from).toISOString(),
      to: new Date(from + 3.6e6).toISOString(),
    }));
  if (budget.left < hours.length) return null;
  const groups: RequestGroup[] = [];
  let trimmed = false;
  for (const hour of hours) {
    const part = await read(hour);
    // Busiest first: a full page drops only the hour's long tail.
    if (part.length >= limits.maxPageSize) trimmed = true;
    groups.push(...part);
  }
  return { groups, trimmed };
}

async function resolveZone(
  token: string,
  site: string,
  config: CloudflareConfig,
  state: CrawlerState,
): Promise<CloudflareZone & { host: string }> {
  const configured = config.zoneId?.trim();
  if (configured) return { host: site, id: configured, name: configured };
  if (state.zone?.host === site) return state.zone;
  return { host: site, ...(await findZone(token, site)) };
}

function siteOf(ctx: HubRunContext<CloudflareConfig>) {
  const site = normalizeHost(ctx.project.domain);
  if (!site) throw new HubSetupError("Give the project its website's domain.");
  if (!ctx.secret) throw new HubSetupError("Add a Cloudflare API token.");
  return { site, token: ctx.secret };
}

/** Connect's live check: the zone is found and its analytics readable. */
async function check(ctx: HubRunContext<CloudflareConfig>): Promise<void> {
  const { site, token } = siteOf(ctx);
  const zone = await resolveZone(token, site, ctx.config, {});
  await readLimits(token, zone.id);
}

async function sync(
  ctx: HubRunContext<CloudflareConfig>,
): Promise<HubRunResult> {
  const { site, token } = siteOf(ctx);
  const state = crawlerStateSchema.parse(ctx.state ?? {});
  const zone = await resolveZone(token, site, ctx.config, state);
  const limits = await readLimits(token, zone.id);
  const plan = planDays(ctx.now, limits.notOlderThan, state.readDays ?? []);
  const budget: Budget = { left: MAX_QUERIES_PER_RUN - 2 };
  const hosts = [site, `www.${site}`];

  const read: string[] = [];
  const rows: CrawlerDailyRow[] = [];
  let trimmed = false;
  let stopped: "budget" | "rate" | null = null;
  for (const day of plan.days) {
    let result: Awaited<ReturnType<typeof readDay>>;
    try {
      result = await readDay({
        token,
        zoneId: zone.id,
        hosts,
        day,
        limits,
        now: ctx.now,
        budget,
      });
    } catch (error) {
      // Keep what was read; the next run carries on.
      if (error instanceof CloudflareRateLimitError && read.length > 0) {
        stopped = "rate";
        break;
      }
      throw error;
    }
    if (!result) {
      stopped = "budget";
      break;
    }
    read.push(day);
    rows.push(...crawlerRows(ctx.project.id, day, result.groups));
    trimmed ||= result.trimmed;
  }

  await CrawlersRepository.replaceDays(ctx.project.id, read, rows);
  const final = utcDaysBefore(ctx.now, RECENT_DAYS - 1);
  const readDays = sort(
    [
      ...new Set([
        ...(state.readDays ?? []).filter((day) => day >= plan.earliest),
        ...read.filter((day) => day <= final),
      ]),
    ],
    (a, b) => a.localeCompare(b),
  );
  const left = plan.pending + (plan.days.length - read.length);
  await ctx.saveState({
    zone,
    readDays,
    olderDaysLeft: left,
  } satisfies CrawlerState);

  const requests = rows.reduce((sum, row) => sum + row.requests, 0);
  const parts = [
    `${requests.toLocaleString("en-US")} crawler requests over ${read.length} ${read.length === 1 ? "day" : "days"}`,
  ];
  if (left > 0) parts.push(`${formatCount(left)} older days to read next`);
  if (trimmed) parts.push("the busiest hours' rarest requests left out");
  if (stopped === "rate") parts.push("paused at Cloudflare's query limit");
  return {
    rowsWritten: rows.length,
    dataThrough: read[0] ?? null,
    message: parts.join(", "),
  };
}

export const CrawlerSyncService = { check, sync } as const;
