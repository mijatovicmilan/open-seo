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

describe("ChatGPT App Store campaigns", () => {
  const guide = "/guides/best-free-weight-tracking-apps";
  const token = "gpt-best-free-weight-tracking";

  it("matches the home page, a slug and a truncated slug ending in a hyphen", () => {
    expect(campaignPage(token, [guide])).toBe(guide);
    expect(campaignPage("gpt-home", PATHS)).toBe("/");
    expect(campaignPage("gpt-track-weight", PATHS)).toBe("/blog/track-weight");
  });

  it("distinguishes Help from Features without changing hub or legacy slugs", () => {
    const paths = [
      "/help",
      "/features",
      "/help/shared-goals",
      "/features/shared-goals",
      "/help/widgets-and-reminders",
      "/features/widgets-and-reminders",
    ];
    expect(campaignPage("gpt-help", paths)).toBe("/help");
    expect(campaignPage("gpt-features", paths)).toBe("/features");
    expect(campaignPage("gpt-help-shared-goals", paths)).toBe(
      "/help/shared-goals",
    );
    expect(campaignPage("gpt-feat-widgets-and-reminders", paths)).toBe(
      "/features/widgets-and-reminders",
    );
    expect(campaignPage("shared-goals", paths)).toBeNull();
    expect(campaignPage("gpt-shared-goals", paths)).toBeNull();
  });

  it("counts the section in Apple's limit and rejects colliding tokens", () => {
    const page = "/help/import-weight-history-summary";
    expect(campaignPage("gpt-help-import-weight-history", [page])).toBe(page);
    expect(
      campaignPage("gpt-help-import-weight-history", [
        page,
        "/help/import-weight-history-csv",
      ]),
    ).toBeNull();
    expect(
      campaignPage("gpt-help-foo", ["/help/foo", "/tools/help-foo"]),
    ).toBeNull();
  });

  it("prefers a literal slug and rejects ambiguous short names", () => {
    const literal = "/tools/" + token;
    expect(campaignPage(token, [guide, literal])).toBe(literal);
    expect(campaignPage(token, [guide, guide + "-for-iphone"])).toBeNull();
    expect(campaignPage("gpt-faq", PATHS)).toBeNull();
  });
});
