import { describe, expect, it } from "vitest";
import { BingAiCsvError, parseBingAiCsv } from "./bingAiCsv";

describe("Bing AI Performance CSV", () => {
  it("reads the cited-pages export into paths, summing URLs that share one", () => {
    const csv = [
      "﻿Page,Citations",
      "https://example.com/blog/,12",
      '"https://example.com/blog?ref=x","1,003"',
      "https://example.com/about,4",
    ].join("\r\n");
    expect(
      parseBingAiCsv(csv, "AIPerformance_Pages_2026-06-01_2026-06-30.csv"),
    ).toEqual({
      kind: "pages",
      rows: [
        { path: "/blog", citations: 1015 },
        { path: "/about", citations: 4 },
      ],
      periodStart: "2026-06-01",
      periodEnd: "2026-06-30",
    });
  });

  it("finds the header below a preamble and reads queries with intent and topic", () => {
    const csv = [
      "AI Performance - Grounding queries",
      "Date range: 6/1/2026 - 6/30/2026",
      "",
      "Grounding Query,Citations,Intent,Topic",
      '"best weight tracker, free",7,Commercial,Health',
      "weight tracker app,3,,",
    ].join("\n");
    expect(parseBingAiCsv(csv, "export.csv")).toEqual({
      kind: "queries",
      rows: [
        {
          query: "best weight tracker, free",
          citations: 7,
          intent: "Commercial",
          topic: "Health",
        },
        {
          query: "weight tracker app",
          citations: 3,
          intent: null,
          topic: null,
        },
      ],
      periodStart: "2026-06-01",
      periodEnd: "2026-06-30",
    });
  });

  it("reads the time series in Bing's US date format, oldest day first", () => {
    const csv = "Date;Citations;Cited pages\n6/2/2026;5;2\n6/1/2026;3;1\n";
    expect(parseBingAiCsv(csv, "timeseries.csv")).toEqual({
      kind: "timeseries",
      rows: [
        { date: "2026-06-01", citations: 3, citedPages: 1 },
        { date: "2026-06-02", citations: 5, citedPages: 2 },
      ],
      periodStart: "2026-06-01",
      periodEnd: "2026-06-02",
    });
  });

  it("rejects a file that is not an AI Performance export", () => {
    expect(() => parseBingAiCsv("Keyword,Clicks\nfoo,1", "x.csv")).toThrow(
      BingAiCsvError,
    );
  });
});
