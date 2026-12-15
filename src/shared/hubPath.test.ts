import { describe, expect, it } from "vitest";
import { isOnSite, normalizeHost, normalizePath } from "./hubPath";

describe("normalizePath", () => {
  it("gives every source's form of a page the same path", () => {
    const forms = [
      "https://weightracker.app/blog/goal-weight/",
      "https://WWW.Weightracker.app/blog/goal-weight?utm_source=chatgpt.com#top",
      "http://weightracker.app//blog//goal-weight",
      "/blog/goal-weight/",
      "/blog/goal-weight/index.html",
    ];
    for (const form of forms) {
      expect(normalizePath(form)).toBe("/blog/goal-weight");
    }
  });

  it("keeps the root and the path's letter case, and upper-cases escapes", () => {
    expect(normalizePath("https://tinythen.com")).toBe("/");
    expect(normalizePath("https://tinythen.com/index.html")).toBe("/");
    expect(normalizePath("/Features/Albums")).toBe("/Features/Albums");
    expect(normalizePath("/caf%c3%a9")).toBe("/caf%C3%A9");
    expect(normalizePath("/café")).toBe("/caf%C3%A9");
  });

  it("refuses what is not a web page", () => {
    expect(normalizePath("")).toBeNull();
    expect(normalizePath("mailto:a@b.c")).toBeNull();
    expect(normalizePath("weightracker.app/blog")).toBeNull();
  });
});

describe("hosts", () => {
  it("compares hosts without case, www, port or trailing dot", () => {
    expect(normalizeHost("WWW.TinyThen.com.")).toBe("tinythen.com");
    expect(normalizeHost("https://tinythen.com:8443/x")).toBe("tinythen.com");
    expect(isOnSite("https://blog.tinythen.com/a", "tinythen.com")).toBe(true);
    expect(isOnSite("https://www.tinythen.com/a", "tinythen.com")).toBe(true);
    expect(isOnSite("https://nottinythen.com/a", "tinythen.com")).toBe(false);
  });
});
