import { uniqueBy } from "remeda";
import { z } from "zod";
import { HUB_SENTRY_SCOPES } from "@/shared/hubEnums";
import { normalizeHost, normalizePath } from "@/shared/hubPath";
import { utcDay, utcDaysBefore } from "../hubDb";
import {
  SENTRY_SOURCE,
  sentryProjectScope,
  type SentryScope,
} from "../quality/annotationScope";
import {
  QualityRepository,
  type AnnotationInput,
  type SentryIssueRow,
} from "../quality/QualityRepository";
import {
  getSentryIssueHistory,
  getSentryIssueUrl,
  listSentryIssues,
  listSentryProjects,
  listSentryReleases,
  sentryReleaseUrl,
  type SentryIssue,
  type SentryProject,
} from "../quality/sentryApi";
import {
  dailyEvents,
  errorSpikes,
  releaseLabel,
} from "../quality/sentrySignals";
import { defineConnector, HubSetupError } from "../types";
import { formatCount } from "@/shared/format";

// Seenly growth hub, area F (Quality): the Sentry projects that belong to
// this site, every hour. Issues seen in the last two weeks go into
// hub_sentry_issues (with the page they happen on when it is on the
// site, and whose they are); new issues, issues that came back, releases and error spikes
// become annotations the charts can overlay. Read only.
// A project is the site's (its frontend), the backend API's or the mobile
// app's (from its platform, or as the settings name them): the API's and
// the app's marks go under their own sources, so the site's page drawers
// and change read never see a backend release or an app crash. Releases
// of development builds ("app.example.dev@1.2") are left out.

export const WINDOW_DAYS = 14;
const RELEASE_DAYS = 30;
export const KEEP_ISSUES_DAYS = 90;
// Issues read in full (first release, regressions, URL) per run; the rest
// wait for the next hour.
const DETAILS_PER_RUN = 15;

const configSchema = z.object({
  orgSlug: z.string().trim().min(1, "Give the Sentry organization slug."),
  projects: z
    .string()
    .trim()
    .min(1, "Name this site's Sentry projects (their slugs)."),
  apiProjects: z.string().trim().optional(),
  appProjects: z.string().trim().optional(),
});
type SentryConfig = z.infer<typeof configSchema>;

// A development build's release: the app's bundle id ends in ".dev".
const DEV_RELEASE = /\.dev@/;

const slugsIn = (text: string | undefined) =>
  (text ?? "")
    .split(/[\s,]+/)
    .map((slug) => slug.trim())
    .filter(Boolean);

type ScopedProject = SentryProject & { scope: SentryScope };

/** The configured projects with their scope, or a message naming the
 *  ones the token sees. */
async function chosenProjects(
  token: string,
  config: SentryConfig,
): Promise<ScopedProject[]> {
  const all = await listSentryProjects(token, config.orgSlug);
  const slugs = slugsIn(config.projects);
  const missing = slugs.filter((slug) => !all.some((p) => p.slug === slug));
  if (missing.length > 0) {
    const seen = all.map((p) => p.slug).join(", ") || "none";
    throw new HubSetupError(
      `Sentry has no project "${missing.join('", "')}" in ${config.orgSlug}. This token sees: ${seen}.`,
    );
  }
  const apis = slugsIn(config.apiProjects);
  const apps = slugsIn(config.appProjects);
  const stray = [...apis, ...apps].filter((slug) => !slugs.includes(slug));
  if (stray.length > 0) {
    throw new HubSetupError(
      `"${stray.join('", "')}" is not one of this site's Sentry projects above.`,
    );
  }
  return all
    .filter((p) => slugs.includes(p.slug))
    .map((p) => ({
      ...p,
      scope: sentryProjectScope(p, { api: apis, app: apps }),
    }));
}

/** The issue's page, when its URL is on the site itself (not a subdomain
 *  app, whose paths are not the site's pages). */
function pathOnSite(url: string | null, domain: string | null): string | null {
  if (!url || !domain) return null;
  try {
    return normalizeHost(new URL(url).hostname) === normalizeHost(domain)
      ? normalizePath(url)
      : null;
  } catch {
    return null;
  }
}

const severityOf = (level: string | null | undefined) =>
  level === "fatal" || level === "error"
    ? ("bad" as const)
    : level === "warning"
      ? ("warn" as const)
      : ("info" as const);

const cut = (text: string, max: number) =>
  text.length > max ? `${text.slice(0, max - 1)}…` : text;

type Details = { path: string | null; release: string | null };

export const sentryConnector = defineConnector({
  id: "sentry",
  label: "Sentry",
  description:
    "New errors and releases, marked on the charts so a drop can be traced to a deploy.",
  cadence: { every: "hour" },
  available: true,
  credential: {
    provider: "sentry",
    label: "Sentry auth token",
    help: "Sentry → Settings → Auth Tokens: a token with project:read, event:read and org:read.",
    fields: [{ name: "token", label: "Auth token", env: "SENTRY_READ_TOKEN" }],
  },
  config: {
    fields: [
      { name: "orgSlug", label: "Organization slug", env: "SENTRY_ORG_SLUG" },
      {
        name: "projects",
        label: "Sentry projects",
        placeholder: "web, api",
        help: "The slugs of this site's Sentry projects, separated by commas. Their issues and releases are marked on this project's charts.",
      },
      {
        name: "apiProjects",
        label: "Backend API projects",
        placeholder: "api",
        optional: true,
        help: "The ones above that are a backend; found from each project's platform (Node, Python, Go, ...) when left empty. The API's releases and errors show in Quality, never on the site's pages.",
      },
      {
        name: "appProjects",
        label: "Mobile app projects",
        placeholder: "mobile-app",
        optional: true,
        help: "The ones above that are the mobile app; found from each project's platform when left empty. The app's releases and crashes show with the app, never on the site's pages.",
      },
    ],
    schema: configSchema,
  },
  check: async ({ config, secret }) => {
    if (!secret) return;
    await chosenProjects(secret, config);
  },
  run: async ({ project, config, secret, now }) => {
    if (!secret) throw new HubSetupError("Add a Sentry auth token.");
    const org = config.orgSlug;
    const projects = await chosenProjects(secret, config);
    const windowStart = utcDaysBefore(now, WINDOW_DAYS);
    const [issues, known] = await Promise.all([
      listSentryIssues(
        secret,
        org,
        projects.map((p) => p.id),
        WINDOW_DAYS,
      ),
      QualityRepository.knownSentryIssues(project.id),
    ]);

    const scopeOf = new Map(projects.map((p) => [p.slug, p.scope]));
    const issueScope = (issue: SentryIssue): SentryScope =>
      scopeOf.get(issue.project.slug) ?? "web";
    const annotations: AnnotationInput[] = [];
    const mark = (
      scope: SentryScope,
      row: Omit<AnnotationInput, "projectId" | "source">,
    ) =>
      annotations.push({
        projectId: project.id,
        source: SENTRY_SOURCE[scope],
        ...row,
      });

    // Full reads for issues new to us and issues that came back.
    let budget = DETAILS_PER_RUN;
    let deferred = 0;
    const details = async (
      issue: SentryIssue,
      stored: Details | undefined,
    ): Promise<Details | null> => {
      if (stored && issue.substatus !== "regressed") return stored;
      if (budget <= 0) return stored ?? null;
      budget -= 1;
      let history: Awaited<ReturnType<typeof getSentryIssueHistory>>;
      let url: string | null = null;
      try {
        history = await getSentryIssueHistory(secret, org, issue.id);
        if (!stored) url = await getSentryIssueUrl(secret, org, issue.id);
      } catch (error) {
        // One unreadable issue must not stop the sync: keep it without
        // its details.
        if (error instanceof HubSetupError) throw error;
        return stored ?? { path: null, release: null };
      }
      for (const regression of history.regressions) {
        if (regression.at.slice(0, 10) < windowStart) continue;
        mark(issueScope(issue), {
          externalId: `regression:${issue.id}:${regression.id}`,
          kind: "error_regression",
          date: regression.at.slice(0, 10),
          at: regression.at,
          path: stored?.path ?? null,
          title: cut(`Error came back: ${issue.title}`, 160),
          detail: `${issue.project.slug}${issue.culprit ? ` · ${issue.culprit}` : ""}`,
          url: issue.permalink ?? null,
          severity: "warn",
        });
      }
      return (
        stored ?? {
          path: pathOnSite(url, project.domain),
          release: history.firstRelease,
        }
      );
    };

    const rows: SentryIssueRow[] = [];
    let fresh = 0;
    for (const issue of issues) {
      const found = await details(issue, known.get(issue.id));
      if (!found) {
        deferred += 1;
        continue;
      }
      const firstSeen = issue.lifetime?.firstSeen ?? issue.firstSeen;
      rows.push({
        projectId: project.id,
        issueId: issue.id,
        title: cut(issue.title, 500),
        culprit: issue.culprit ?? null,
        level: issue.level ?? null,
        status: issue.status ?? null,
        firstSeen,
        lastSeen: issue.lifetime?.lastSeen ?? issue.lastSeen,
        events: issue.lifetime?.count ?? issue.count,
        users: issue.lifetime?.userCount ?? issue.userCount,
        path: found.path,
        release: found.release,
        permalink: issue.permalink ?? null,
        scope: issueScope(issue),
      });
      if (firstSeen.slice(0, 10) < windowStart) continue;
      fresh += 1;
      mark(issueScope(issue), {
        externalId: `issue:${issue.id}`,
        kind: "error_new",
        date: firstSeen.slice(0, 10),
        at: firstSeen,
        path: found.path,
        title: cut(`New error: ${issue.title}`, 160),
        detail: `${issue.project.slug}${found.release ? ` · first in ${releaseLabel(found.release)}` : ""}`,
        url: issue.permalink ?? null,
        severity: severityOf(issue.level),
      });
    }

    const releaseSince = utcDaysBefore(now, RELEASE_DAYS);
    const releases: Record<SentryScope, AnnotationInput[]> = {
      web: [],
      api: [],
      app: [],
    };
    for (const sentryProject of projects) {
      const scope = sentryProject.scope;
      for (const release of await listSentryReleases(
        secret,
        org,
        sentryProject.id,
      )) {
        const at = release.dateReleased ?? release.dateCreated;
        const externalId = `release:${release.version}`;
        if (
          at.slice(0, 10) < releaseSince ||
          DEV_RELEASE.test(release.version) ||
          releases[scope].some((row) => row.externalId === externalId)
        ) {
          continue;
        }
        const newIssues = release.newGroups ?? 0;
        releases[scope].push({
          projectId: project.id,
          source: SENTRY_SOURCE[scope],
          externalId,
          kind: "release",
          date: at.slice(0, 10),
          at,
          path: null,
          title: cut(
            `Release ${releaseLabel(release.shortVersion ?? release.version)}`,
            160,
          ),
          detail: `${sentryProject.slug}${newIssues > 0 ? ` · ${newIssues} new ${newIssues === 1 ? "issue" : "issues"}` : ""}`,
          url: sentryReleaseUrl(org, release.version),
          severity: "info",
        });
      }
    }

    // Spikes per scope: an API or app error wave is no spike on the site.
    const spikesOf = (scope: SentryScope): AnnotationInput[] => {
      const projectQuery = projects
        .filter((p) => p.scope === scope)
        .map((p) => `project=${p.id}`)
        .join("&");
      const scoped = issues.filter((issue) => issueScope(issue) === scope);
      return errorSpikes(dailyEvents(scoped)).map((spike) => ({
        projectId: project.id,
        source: SENTRY_SOURCE[scope],
        externalId: `spike:${spike.date}`,
        kind: "error_spike",
        date: spike.date,
        at: null,
        path: null,
        title: `Error spike: ${spike.events} events`,
        detail: `Usually about ${Math.round(spike.usual)} a day.`,
        url: `https://sentry.io/organizations/${encodeURIComponent(org)}/issues/?${projectQuery}&start=${spike.date}T00:00:00&end=${spike.date}T23:59:59&sort=freq`,
        severity: "bad",
      }));
    };
    const spikes: Record<SentryScope, AnnotationInput[]> = {
      web: spikesOf("web"),
      api: spikesOf("api"),
      app: spikesOf("app"),
    };

    // Marks a project left under another scope's source (its scope
    // changed, or it was read before API projects had their own) move to
    // its scope's. Their detail starts with the project's slug.
    const markScope = (detail: string | null) =>
      scopeOf.get((detail ?? "").split(" · ")[0] ?? "");
    const strays = (
      await QualityRepository.listAnnotationsOf(
        project.id,
        Object.values(SENTRY_SOURCE),
      )
    ).flatMap(({ id: _id, ...row }) => {
      const scope = markScope(row.detail);
      return scope && SENTRY_SOURCE[scope] !== row.source
        ? [{ row, scope }]
        : [];
    });
    for (const source of new Set(strays.map(({ row }) => row.source))) {
      await QualityRepository.deleteAnnotations(
        project.id,
        source,
        strays
          .filter(({ row }) => row.source === source)
          .map(({ row }) => row.externalId),
      );
    }
    if (strays.length > 0) {
      await QualityRepository.upsertAnnotations(
        uniqueBy(
          strays.map(({ row, scope }) => ({
            ...row,
            source: SENTRY_SOURCE[scope],
          })),
          (row) => `${row.source} ${row.externalId}`,
        ),
      );
    }

    await QualityRepository.upsertSentryIssues(rows);
    await QualityRepository.upsertAnnotations(annotations);
    for (const scope of HUB_SENTRY_SCOPES) {
      await QualityRepository.replaceAnnotations(
        {
          projectId: project.id,
          source: SENTRY_SOURCE[scope],
          kind: "release",
          fromDate: releaseSince,
        },
        releases[scope],
      );
      await QualityRepository.replaceAnnotations(
        {
          projectId: project.id,
          source: SENTRY_SOURCE[scope],
          kind: "error_spike",
          fromDate: windowStart,
        },
        spikes[scope],
      );
    }
    await QualityRepository.pruneSentryIssues(
      project.id,
      new Date(now.getTime() - KEEP_ISSUES_DAYS * 86_400_000).toISOString(),
    );

    // Counted as the Quality screen counts them: the last 14 days, today
    // included.
    const countFrom = utcDaysBefore(now, WINDOW_DAYS - 1);
    const releasesIn = (marks: readonly AnnotationInput[], what: string) => {
      const count = marks.filter((row) => row.date >= countFrom).length;
      return `${formatCount(count)} ${what}${count === 1 ? "" : "s"}`;
    };
    const parts = [
      `${formatCount(rows.length)} issues in ${WINDOW_DAYS} days`,
      `${formatCount(fresh)} new`,
      releasesIn(releases.web, "release"),
    ];
    if (projects.some((p) => p.scope === "api")) {
      parts.push(releasesIn(releases.api, "API release"));
    }
    if (projects.some((p) => p.scope === "app")) {
      parts.push(releasesIn(releases.app, "app release"));
    }
    const spikeCount =
      spikes.web.length + spikes.api.length + spikes.app.length;
    if (spikeCount > 0) parts.push(`${formatCount(spikeCount)} spikes`);
    if (deferred > 0) parts.push(`${formatCount(deferred)} more next hour`);
    return {
      rowsWritten: rows.length,
      dataThrough: utcDay(now),
      message: parts.join(", "),
    };
  },
});
