import { z } from "zod";
import { HubSetupError } from "../types";

// Seenly growth hub, area F (Quality): the Sentry API, read only. Projects,
// the issues seen in a window (with their lifetime numbers and daily event
// buckets), one issue's first release and activity, its URL tag, and
// releases.

const BASE = "https://sentry.io/api/0/";
const TIMEOUT_MS = 20_000;

type Get = { data: unknown; next: string | null };

/** The next page's URL from Sentry's Link header, when it has results. */
function nextPage(link: string | null): string | null {
  for (const part of link?.split(",") ?? []) {
    if (/rel="next"/.test(part) && /results="true"/.test(part)) {
      return /<([^>]+)>/.exec(part)?.[1] ?? null;
    }
  }
  return null;
}

async function sentryGet(
  token: string,
  pathOrUrl: string,
  notFound?: string,
): Promise<Get> {
  const url = pathOrUrl.startsWith("https://")
    ? pathOrUrl
    : `${BASE}${pathOrUrl}`;
  const response = await fetch(url, {
    headers: { authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (response.status === 401) {
    throw new HubSetupError("Sentry rejected the auth token.");
  }
  if (response.status === 403) {
    throw new HubSetupError(
      "The Sentry token is missing a scope: it needs org:read, project:read and event:read.",
    );
  }
  if (response.status === 404 && notFound) throw new HubSetupError(notFound);
  if (!response.ok) {
    const where = new URL(url).pathname.replace(/^\/api\/0\//, "");
    throw new Error(`Sentry answered ${response.status} for ${where}`);
  }
  return {
    data: await response.json(),
    next: nextPage(response.headers.get("link")),
  };
}

const projectSchema = z.object({
  id: z.string(),
  slug: z.string(),
  platform: z.string().nullish(),
});
export type SentryProject = z.infer<typeof projectSchema>;

export async function listSentryProjects(
  token: string,
  org: string,
): Promise<SentryProject[]> {
  const out: SentryProject[] = [];
  let page: string | null =
    `organizations/${encodeURIComponent(org)}/projects/`;
  for (let i = 0; page && i < 5; i += 1) {
    const result: Get = await sentryGet(
      token,
      page,
      `Sentry has no organization "${org}" this token can read.`,
    );
    out.push(...z.array(projectSchema).parse(result.data));
    page = result.next;
  }
  return out;
}

const count = z.union([z.number(), z.string()]).transform(Number);

const issueSchema = z.object({
  id: z.string(),
  title: z.string(),
  culprit: z.string().nullish(),
  level: z.string().nullish(),
  status: z.string().nullish(),
  substatus: z.string().nullish(),
  permalink: z.string().nullish(),
  firstSeen: z.string(),
  lastSeen: z.string(),
  count,
  userCount: z.number(),
  project: z.object({ slug: z.string() }),
  // firstSeen/count above are bounded by the query's window; lifetime
  // holds the issue's whole history.
  lifetime: z
    .object({
      firstSeen: z.string().nullish(),
      lastSeen: z.string().nullish(),
      count: count.nullish(),
      userCount: z.number().nullish(),
    })
    .nullish(),
  // { "14d": [[unix seconds, events], ...] }, one bucket a day.
  stats: z
    .record(z.string(), z.array(z.tuple([z.number(), z.number()])))
    .nullish(),
});
export type SentryIssue = z.infer<typeof issueSchema>;

const MAX_ISSUE_PAGES = 3;

/** Issues of the given projects seen in the last `days` days, resolved
 *  ones included, newest activity first (at most 300). */
export async function listSentryIssues(
  token: string,
  org: string,
  projectIds: readonly string[],
  days: number,
): Promise<SentryIssue[]> {
  const params = new URLSearchParams({
    statsPeriod: `${days}d`,
    groupStatsPeriod: "14d",
    query: `lastSeen:-${days}d`,
    sort: "date",
    limit: "100",
  });
  for (const id of projectIds) params.append("project", id);
  const out: SentryIssue[] = [];
  let page: string | null =
    `organizations/${encodeURIComponent(org)}/issues/?${params.toString()}`;
  for (let i = 0; page && i < MAX_ISSUE_PAGES; i += 1) {
    const result: Get = await sentryGet(token, page);
    out.push(...z.array(issueSchema).parse(result.data));
    page = result.next;
  }
  return out;
}

const detailSchema = z.object({
  firstRelease: z
    .object({ version: z.string(), shortVersion: z.string().nullish() })
    .nullish(),
  activity: z
    .array(
      z.object({ id: z.string(), type: z.string(), dateCreated: z.string() }),
    )
    .nullish(),
});

/** The release the issue first appeared in, and when it came back after
 *  being resolved. */
export async function getSentryIssueHistory(
  token: string,
  org: string,
  issueId: string,
): Promise<{
  firstRelease: string | null;
  regressions: { id: string; at: string }[];
}> {
  const { data } = await sentryGet(
    token,
    `organizations/${encodeURIComponent(org)}/issues/${encodeURIComponent(issueId)}/`,
  );
  const detail = detailSchema.parse(data);
  return {
    firstRelease:
      detail.firstRelease?.shortVersion ?? detail.firstRelease?.version ?? null,
    regressions: (detail.activity ?? [])
      .filter((entry) => entry.type === "set_regression")
      .map((entry) => ({ id: entry.id, at: entry.dateCreated })),
  };
}

const tagSchema = z.object({
  key: z.string(),
  topValues: z.array(z.object({ value: z.string().nullish() })).nullish(),
});

/** The URL the issue is seen on most, when its events carry one. */
export async function getSentryIssueUrl(
  token: string,
  org: string,
  issueId: string,
): Promise<string | null> {
  const { data } = await sentryGet(
    token,
    `organizations/${encodeURIComponent(org)}/issues/${encodeURIComponent(issueId)}/tags/`,
  );
  const tags = z.array(tagSchema).parse(data);
  return tags.find((tag) => tag.key === "url")?.topValues?.[0]?.value ?? null;
}

const releaseSchema = z.object({
  version: z.string(),
  shortVersion: z.string().nullish(),
  dateCreated: z.string(),
  dateReleased: z.string().nullish(),
  newGroups: z.number().nullish(),
});
export type SentryRelease = z.infer<typeof releaseSchema>;

/** A project's latest releases (one page, newest first). */
export async function listSentryReleases(
  token: string,
  org: string,
  projectId: string,
): Promise<SentryRelease[]> {
  const { data } = await sentryGet(
    token,
    `organizations/${encodeURIComponent(org)}/releases/?project=${encodeURIComponent(projectId)}&per_page=100`,
  );
  return z.array(releaseSchema).parse(data);
}

/** Where a person opens the release in Sentry. */
export function sentryReleaseUrl(org: string, version: string): string {
  return `https://sentry.io/organizations/${encodeURIComponent(org)}/releases/${encodeURIComponent(version)}/`;
}
