import { describe, expect, it } from "vitest";
import { rankItems, type SearchItem } from "./searchItems";

const item = (title: string, context?: string): SearchItem => ({
  id: title,
  kind: "page",
  title,
  context,
  href: "/",
  icon: () => null,
});

describe("rankItems", () => {
  it("needs every word and puts titles that start with the query first", () => {
    const items = [
      item("/guides/best-free-weight-tracking-apps", "Discovery"),
      item("Traffic", "Seenly"),
      item("Weight Tracker app", "Project"),
    ];

    expect(rankItems(items, "weight").map((row) => row.title)).toEqual([
      "Weight Tracker app",
      "/guides/best-free-weight-tracking-apps",
    ]);
    expect(rankItems(items, "traffic seenly").map((row) => row.title)).toEqual([
      "Traffic",
    ]);
  });
});
