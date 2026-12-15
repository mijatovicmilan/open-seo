import { describe, expect, it } from "vitest";
import { campaignPage } from "./campaignPage";

const PATHS = ["/", "/blog/track-weight", "/pricing", "/a/faq", "/b/faq"];

describe("campaignPage", () => {
  it("matches a slug, a path, a URL and the home page", () => {
    expect(campaignPage("track-weight", PATHS)).toBe("/blog/track-weight");
    expect(campaignPage("Pricing", PATHS)).toBe("/pricing");
    expect(campaignPage("/blog/track-weight/", PATHS)).toBe(
      "/blog/track-weight",
    );
    expect(campaignPage("https://weightracker.app/pricing?x=1", PATHS)).toBe(
      "/pricing",
    );
    expect(campaignPage("home", PATHS)).toBe("/");
  });

  it("gives no page when the slug is unknown or names two pages", () => {
    expect(campaignPage("spring-sale", PATHS)).toBeNull();
    expect(campaignPage("faq", PATHS)).toBeNull();
  });
});
