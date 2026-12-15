import { beforeEach, describe, expect, it, vi } from "vitest";
import { APP_ANNOTATION_SOURCE } from "../quality/annotationScope";
import {
  QualityRepository,
  type AnnotationInput,
} from "../quality/QualityRepository";
import {
  getSentryIssueHistory,
  getSentryIssueUrl,
  listSentryIssues,
  listSentryProjects,
  listSentryReleases,
} from "../quality/sentryApi";
import type * as SentryApi from "../quality/sentryApi";
import { sentryConnector } from "./sentry";

vi.mock("../quality/sentryApi", async (importOriginal) => ({
  ...(await importOriginal<typeof SentryApi>()),
  listSentryProjects: vi.fn(),
  listSentryIssues: vi.fn(),
  listSentryReleases: vi.fn(),
  getSentryIssueHistory: vi.fn(),
  getSentryIssueUrl: vi.fn(),
}));
vi.mock("../quality/QualityRepository", () => ({
  QualityRepository: {
    knownSentryIssues: vi.fn(),
    upsertSentryIssues: vi.fn(),
    upsertAnnotations: vi.fn(),
    deleteAnnotations: vi.fn(),
    replaceAnnotations: vi.fn(),
    pruneSentryIssues: vi.fn(),
  },
}));

const NOW = new Date("2026-12-15T10:00:00Z");

function issue(id: string, project: string) {
  return {
    id,
    title: `Error ${id}`,
    firstSeen: "2026-12-10T08:00:00Z",
    lastSeen: "2026-12-14T08:00:00Z",
    count: 3,
    userCount: 1,
    project: { slug: project },
  };
}

const release = (version: string, date: string) => ({
  version,
  dateCreated: `${date}T08:00:00Z`,
});

function run(appProjects?: string) {
  return sentryConnector.run({
    project: { id: "p1", organizationId: "o1", name: "Site", domain: "a.com" },
    config: { orgSlug: "org", projects: "web, mobile", appProjects },
    secret: "token",
    state: null,
    saveState: vi.fn(),
    now: NOW,
    trigger: "schedule",
    dryOutbound: false,
  });
}

/** Every annotation the run kept, as "source kind externalId". */
function kept(): string[] {
  const rows: AnnotationInput[] = [
    ...(vi.mocked(QualityRepository.upsertAnnotations).mock.calls[0]?.[0] ??
      []),
    ...vi
      .mocked(QualityRepository.replaceAnnotations)
      .mock.calls.flatMap(([, replaced]) => replaced),
  ];
  return rows.map((row) => `${row.source} ${row.kind} ${row.externalId}`);
}

beforeEach(() => {
  vi.mocked(listSentryProjects).mockResolvedValue([
    { id: "1", slug: "web", platform: "javascript-nextjs" },
    { id: "2", slug: "mobile", platform: "react-native" },
  ]);
  vi.mocked(listSentryIssues).mockResolvedValue([
    issue("10", "web"),
    issue("20", "mobile"),
  ]);
  vi.mocked(listSentryReleases).mockImplementation(async (_t, _o, id) =>
    id === "1"
      ? [release("abc123", "2026-12-12")]
      : [
          release("app.example@1.0.21+18", "2026-12-11"),
          release("app.example.dev@1.0.22+1", "2026-12-13"),
          release("app.example@1.0.20+17", "2026-11-25"),
        ],
  );
  vi.mocked(QualityRepository.knownSentryIssues).mockResolvedValue(new Map());
  vi.mocked(getSentryIssueHistory).mockResolvedValue({
    firstRelease: null,
    regressions: [],
  });
  vi.mocked(getSentryIssueUrl).mockResolvedValue(null);
});

describe("sentryConnector.run", () => {
  it("keeps the mobile app's errors and releases apart from the site's, without dev builds", async () => {
    const result = await run();

    expect(new Set(kept())).toEqual(
      new Set([
        "sentry error_new issue:10",
        "sentry release release:abc123",
        `${APP_ANNOTATION_SOURCE} error_new issue:20`,
        `${APP_ANNOTATION_SOURCE} release release:app.example@1.0.21+18`,
        `${APP_ANNOTATION_SOURCE} release release:app.example@1.0.20+17`,
      ]),
    );
    // Releases counted like the Quality screen's tiles: the last 14 days.
    expect(result.message).toContain("1 release, 1 app release");
    // The Errors table filters on each issue's scope.
    const rows = vi.mocked(QualityRepository.upsertSentryIssues).mock
      .calls[0]?.[0];
    expect(rows?.map((row) => `${row.issueId} ${row.scope}`)).toEqual([
      "10 web",
      "20 app",
    ]);
  });

  it("takes the app projects from the settings over their platform", async () => {
    await run("web");

    expect(kept()).toContain(`${APP_ANNOTATION_SOURCE} error_new issue:10`);
    expect(kept()).toContain("sentry error_new issue:20");
  });
});
