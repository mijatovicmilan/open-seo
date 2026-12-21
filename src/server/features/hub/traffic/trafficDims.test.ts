import { describe, expect, it } from "vitest";
import { foldDimRows, type DimSessionRow } from "./trafficDims";

const row = (overrides: Partial<DimSessionRow>): DimSessionRow => ({
  date: "2026-12-01",
  host: "example.com",
  channel: "Direct",
  referringDomain: null,
  utmSource: null,
  dimension: "country",
  value: "US",
  sessions: 1,
  visitors: 1,
  ...overrides,
});

describe("foldDimRows", () => {
  it("sums one value's spellings on the site's host and leaves other hosts out", () => {
    const rows = foldDimRows(
      [
        row({ value: "us", sessions: 2, visitors: 2 }),
        row({ host: "www.example.com", value: "US", sessions: 3, visitors: 2 }),
        row({ host: "app.example.com", value: "US", sessions: 9 }),
        row({ value: null }),
        row({ dimension: "referrer", value: "$direct" }),
        row({ dimension: "referrer", value: "www.Google.com", sessions: 2 }),
        row({ dimension: "referrer", value: "google.com" }),
      ],
      "example.com",
    );
    expect(rows).toEqual([
      {
        date: "2026-12-01",
        dimension: "country",
        value: "US",
        channel: "Direct",
        sessions: 5,
        visitors: 4,
      },
      {
        date: "2026-12-01",
        dimension: "country",
        value: "",
        channel: "Direct",
        sessions: 1,
        visitors: 1,
      },
      {
        date: "2026-12-01",
        dimension: "referrer",
        value: "",
        channel: "Direct",
        sessions: 1,
        visitors: 1,
      },
      {
        date: "2026-12-01",
        dimension: "referrer",
        value: "google.com",
        channel: "Direct",
        sessions: 3,
        visitors: 2,
      },
    ]);
  });

  it("files a visit an AI assistant sent under AI Assistant, whatever PostHog's channel", () => {
    const rows = foldDimRows(
      [
        row({ channel: "Referral", referringDomain: "chatgpt.com" }),
        row({ channel: "Direct", utmSource: "perplexity" }),
      ],
      "example.com",
    );
    expect(rows).toEqual([
      expect.objectContaining({ channel: "AI Assistant", sessions: 2 }),
    ]);
  });
});
