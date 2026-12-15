import { describe, expect, it } from "vitest";
import {
  bingState,
  googleState,
  notIndexedReason,
  notMeantToRank,
} from "./pageStatus";

const inspection = (facts: Partial<Parameters<typeof googleState>[0]>) => ({
  verdict: "NEUTRAL",
  coverageState: null,
  indexingState: null,
  pageFetchState: null,
  ...facts,
});

describe("page index state", () => {
  it("counts PASS and PARTIAL as indexed and an uninspected page as unknown", () => {
    expect(googleState(inspection({ verdict: "PASS" }))).toBe("indexed");
    expect(googleState(inspection({ verdict: "PARTIAL" }))).toBe("indexed");
    expect(googleState(inspection({ verdict: "NEUTRAL" }))).toBe("not_indexed");
    expect(googleState(null)).toBe("unknown");
  });

  it("proves Bing indexing only with impressions", () => {
    expect(bingState({ impressions: 3, lastCrawledAt: null })).toBe("indexed");
    expect(
      bingState({ impressions: 0, lastCrawledAt: "2026-12-01T00:00:00Z" }),
    ).toBe("crawled");
    expect(bingState({ impressions: 0, lastCrawledAt: null })).toBe("unknown");
  });

  it("sets apart pages that should not rank", () => {
    expect(
      notMeantToRank(
        "/a",
        inspection({ indexingState: "BLOCKED_BY_META_TAG" }),
        null,
      ),
    ).toBe("noindex");
    expect(
      notMeantToRank(
        "/a",
        inspection({ coverageState: "Page with redirect" }),
        null,
      ),
    ).toBe("redirect");
    expect(notMeantToRank("/old", null, 301)).toBe("redirect");
    expect(
      notMeantToRank(
        "/a",
        inspection({
          coverageState: "Alternate page with proper canonical tag",
        }),
        null,
      ),
    ).toBe("canonical");
    expect(notMeantToRank("/privacy-policy", null, null)).toBe("utility");
    expect(notMeantToRank("/blog/page/3", null, null)).toBe("utility");
    // A word inside a longer slug is a real page.
    expect(notMeantToRank("/blog/terms-explained", null, null)).toBeNull();
    expect(notMeantToRank("/", null, 200)).toBeNull();
  });

  it("maps Google's coverage states to a reason with a fix", () => {
    expect(notIndexedReason("Crawled - currently not indexed").key).toBe(
      "crawled_not_indexed",
    );
    expect(notIndexedReason("Discovered - currently not indexed").key).toBe(
      "discovered_not_indexed",
    );
    expect(notIndexedReason("Soft 404").key).toBe("soft_404");
    expect(notIndexedReason("Not found (404)").key).toBe("not_found");
    expect(notIndexedReason("URL is unknown to Google").key).toBe(
      "unknown_to_google",
    );
    expect(notIndexedReason("Something new")).toMatchObject({
      key: "other",
      label: "Something new",
    });
  });
});
