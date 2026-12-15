import { describe, expect, it } from "vitest";
import { addDays } from "../hubDb";
import {
  insightState,
  planInsights,
  WEEKLY_CAP,
  type StoredInsight,
} from "./insightLifecycle";
import {
  runInsightRules,
  type InsightCandidate,
  type RuleInput,
  type RulePage,
} from "./insightRules";

const NOW = new Date("2026-12-15T10:00:00Z");
const THROUGH = "2026-12-12";

function page(overrides: Partial<RulePage> = {}): RulePage {
  return {
    path: "/guide",
    inSitemap: true,
    listedSince: "2026-10-01T00:00:00Z",
    google: "indexed",
    notMeantToRank: null,
    reason: null,
    bing: "unknown",
    aiCrawls: 0,
    aiBots: [],
    crawls7: 0,
    errors7: { "4xx": 0, "5xx": 0 },
    errorBots: [],
    aiVisits90: 0,
    sessions: 0,
    signups: 0,
    seenBy: ["Cloudflare"],
    ...overrides,
  };
}

function input(
  pages: RulePage[],
  overrides: Partial<RuleInput> = {},
): RuleInput {
  return {
    now: NOW,
    connected: {
      sitemap: true,
      cloudflare: true,
      inspection: true,
      bing: true,
      search: true,
      traffic: true,
    },
    pages,
    searchClicks: new Map(),
    searchThrough: THROUGH,
    crawlDays: 28,
    annotations: [],
    ...overrides,
  };
}

/** `perDay` clicks for the 14 days to `end`, `before` for 42 before. */
function clicks(end: string, perDay: number, before: number) {
  const series = new Map<string, number>();
  for (let back = 0; back < 56; back += 1) {
    series.set(addDays(end, -back), back < 14 ? perDay : before);
  }
  return series;
}

const kinds = (found: InsightCandidate[]) => found.map((item) => item.kind);

describe("insight rules", () => {
  const notIndexed = {
    google: "not_indexed" as const,
    reason: {
      key: "discovered_not_indexed",
      label: "Discovered, not crawled yet",
      fix: "Link to it.",
    },
  };

  it.each([
    [
      "not_indexed",
      page(notIndexed),
      page({ ...notIndexed, inSitemap: false }),
    ],
    [
      "bing_not_google",
      page({ ...notIndexed, bing: "indexed" }),
      page({ ...notIndexed, bing: "indexed", notMeantToRank: "noindex" }),
    ],
    [
      "bot_errors",
      page({
        crawls7: 20,
        errors7: { "4xx": 0, "5xx": 4 },
        errorBots: ["Googlebot"],
      }),
      page({ crawls7: 200, errors7: { "4xx": 4, "5xx": 0 } }),
    ],
    [
      "unseen",
      page({ seenBy: [] }),
      page({ seenBy: [], listedSince: "2026-12-10T00:00:00Z" }),
    ],
  ] as const)(
    "%s fires on its condition, not on the near miss",
    (kind, hit, miss) => {
      const found = runInsightRules(input([hit]));
      expect(kinds(found)).toEqual([kind]);
      expect(found[0]?.key).toBe(`${kind}:/guide`);
      expect(found[0]?.evidence.sources.length).toBeGreaterThanOrEqual(1);
      expect(runInsightRules(input([miss]))).toEqual([]);
    },
  );

  it("gathers pages AI bots read but AI never sent visits to into one site-wide insight", () => {
    const found = runInsightRules(
      input([
        page({ path: "/a", aiCrawls: 12, aiBots: ["GPTBot"] }),
        page({ path: "/b", aiCrawls: 40, aiBots: ["GPTBot", "ClaudeBot"] }),
        page({ path: "/visited", aiCrawls: 50, aiVisits90: 1 }),
        page({ path: "/few", aiCrawls: 9 }),
      ]),
    );
    expect(found).toHaveLength(1);
    expect(found[0]).toMatchObject({
      key: "ai_unvisited",
      path: null,
      title: "AI bots read 2 pages, but no one came from AI",
      evidence: {
        pages: [
          { path: "/b", value: 40 },
          { path: "/a", value: 12 },
        ],
      },
    });
    expect(found[0]?.body).toContain("Most read: /b (40), /a (12).");
  });

  it("judges AI reads only over the days with crawler data", () => {
    const read = page({ aiCrawls: 12, aiBots: ["GPTBot"] });
    expect(runInsightRules(input([read], { crawlDays: 3 }))).toEqual([]);
    const [found] = runInsightRules(input([read], { crawlDays: 8 }));
    expect(found?.body).toContain("at least 10 times in 8 days");
  });

  it("says nothing about a source that is not connected", () => {
    const found = runInsightRules(
      input(
        [page({ aiCrawls: 12, crawls7: 20, errors7: { "4xx": 9, "5xx": 0 } })],
        {
          connected: {
            sitemap: true,
            cloudflare: false,
            inspection: true,
            bing: true,
            search: true,
            traffic: true,
          },
        },
      ),
    );
    expect(found).toEqual([]);
  });

  it("reports a converting page only when it gets little traffic", () => {
    const busy = Array.from({ length: 5 }, (_, i) =>
      page({ path: `/busy-${i}`, sessions: 400, signups: 2 }),
    );
    const found = runInsightRules(
      input([...busy, page({ path: "/small", sessions: 20, signups: 3 })]),
    );
    expect(found.map((item) => item.key)).toEqual([
      "converts_low_traffic:/small",
    ]);
  });

  describe("search clicks drop", () => {
    const run = (
      series: Map<string, number>,
      overrides: Partial<RuleInput> = {},
    ) =>
      runInsightRules(
        input([page()], {
          searchClicks: new Map([["/guide", series]]),
          ...overrides,
        }),
      ).filter((item) => item.kind === "clicks_drop");

    it("reports a drop that held for two days, with its numbers", () => {
      const [drop] = run(clicks(THROUGH, 2, 6));
      expect(drop?.evidence.facts).toEqual([
        { label: "Clicks, previous 14 days", value: 84 },
        { label: "Clicks, last 14 days", value: 28 },
      ]);
      expect(drop?.evidence.sources).toEqual(["Search Console"]);
    });

    it("waits when the drop shows on the newest day only", () => {
      // 84 clicks per 14 days, then 54 in the 14 to the newest day (a
      // drop) but 60 in the 14 to the day before (not yet one).
      const series = clicks(THROUGH, 6, 6);
      series.set(THROUGH, 0);
      for (let back = 1; back <= 12; back += 1) {
        series.set(addDays(THROUGH, -back), 4);
      }
      expect(run(series)).toEqual([]);
    });

    it("ignores a move below the minimum", () => {
      expect(run(clicks(THROUGH, 0, 1))).toEqual([]);
    });

    it("names the change that explains it from a second source", () => {
      const [drop] = run(clicks(THROUGH, 2, 6), {
        annotations: [
          {
            date: addDays(THROUGH, -10),
            path: "/guide",
            title: "LCP became poor",
            source: "Chrome UX Report",
          },
          {
            date: addDays(THROUGH, -90),
            path: null,
            title: "Old release",
            source: "Sentry",
          },
        ],
      });
      expect(drop?.body).toContain("LCP became poor");
      expect(drop?.evidence.sources).toEqual([
        "Search Console",
        "Chrome UX Report",
      ]);
    });
  });
});

const candidate = (key: string, value = 50): InsightCandidate => ({
  key,
  kind: "unseen",
  path: "/x",
  title: key,
  body: "",
  severity: "warn",
  value,
  effort: 1,
  evidence: { sources: ["Sitemap", "Cloudflare"], facts: [] },
});
const stored = (overrides: Partial<StoredInsight>): StoredInsight => ({
  id: "id-1",
  key: "a",
  status: "seen",
  firstSeenAt: "2026-11-01T00:00:00Z",
  clearedAt: null,
  snoozedUntil: null,
  ...overrides,
});

describe("insight lifecycle", () => {
  it("updates a known key in place and clears one that stopped firing", () => {
    const plan = planInsights(
      [candidate("a")],
      [stored({ status: "done" }), stored({ id: "id-2", key: "b" })],
      NOW,
    );
    expect(plan.insert).toEqual([]);
    expect(plan.update).toEqual([
      { id: "id-1", candidate: candidate("a"), reopen: false },
    ]);
    expect(plan.clear).toEqual(["id-2"]);
  });

  it("reopens a cleared insight whose condition came back", () => {
    const plan = planInsights(
      [candidate("a")],
      [stored({ status: "done", clearedAt: "2026-12-01T00:00:00Z" })],
      NOW,
    );
    expect(plan.update).toEqual([
      { id: "id-1", candidate: candidate("a"), reopen: true },
    ]);
  });

  it("adds at most the weekly cap, best value per effort first", () => {
    const many = Array.from({ length: WEEKLY_CAP + 3 }, (_, i) =>
      candidate(`k${i}`, i),
    );
    const plan = planInsights(many, [], NOW);
    expect(plan.insert).toHaveLength(WEEKLY_CAP);
    expect(plan.held).toBe(3);
    expect(plan.insert[0]?.key).toBe(`k${WEEKLY_CAP + 2}`);
  });

  it("gives back the slots of insights that went away before anyone acted", () => {
    const untouched = Array.from({ length: WEEKLY_CAP }, (_, i) =>
      stored({
        id: `old-${i}`,
        key: `old${i}`,
        firstSeenAt: "2026-12-14T00:00:00Z",
      }),
    );
    const plan = planInsights([candidate("site")], untouched, NOW);
    expect(plan.insert.map((item) => item.key)).toEqual(["site"]);
    expect(plan.held).toBe(0);
  });

  it.each([
    [stored({ status: "new", firstSeenAt: "2026-11-20T00:00:00Z" }), "expired"],
    [stored({ status: "new", firstSeenAt: "2026-12-10T00:00:00Z" }), "new"],
    [
      stored({ status: "snoozed", snoozedUntil: "2026-12-14T00:00:00Z" }),
      "seen",
    ],
    [stored({ status: "done", clearedAt: "2026-12-14T00:00:00Z" }), "resolved"],
    [
      stored({ status: "seen", clearedAt: "2026-12-14T00:00:00Z" }),
      "withdrawn",
    ],
  ] as const)("state of %o is %s", (row, state) => {
    expect(insightState(row, NOW)).toBe(state);
  });
});
