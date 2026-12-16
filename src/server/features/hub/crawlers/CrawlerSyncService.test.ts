import { beforeEach, describe, expect, it, vi } from "vitest";
import { utcDay } from "../hubDb";
import type * as CloudflareApi from "./cloudflareApi";
import { findZone, readGroups, readLimits } from "./cloudflareApi";
import { CrawlerSyncService } from "./CrawlerSyncService";
import { CrawlersRepository } from "./CrawlersRepository";

vi.mock("./cloudflareApi", async (importOriginal) => ({
  ...(await importOriginal<typeof CloudflareApi>()),
  findZone: vi.fn(),
  readLimits: vi.fn(),
  readGroups: vi.fn(),
}));
vi.mock("./CrawlersRepository", () => ({
  CrawlersRepository: { replaceDays: vi.fn() },
}));

const NOW = new Date("2026-12-15T10:00:00Z");
const GPTBOT =
  "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; GPTBot/1.4; +https://openai.com/gptbot)";

function group(path: string, userAgent: string, status = 200, count = 1) {
  return {
    count,
    dimensions: {
      clientRequestPath: path,
      userAgent,
      edgeResponseStatus: status,
      verifiedBotCategory: "",
    },
  };
}

function context(state: unknown = null) {
  return {
    project: {
      id: "p1",
      organizationId: "o1",
      name: "Site",
      domain: "www.example.com",
    },
    config: {},
    secret: "token",
    state,
    saveState: vi.fn(),
    now: NOW,
    trigger: "schedule" as const,
    dryOutbound: false,
  };
}

beforeEach(() => {
  vi.mocked(findZone).mockResolvedValue({ id: "z1", name: "example.com" });
  vi.mocked(readLimits).mockResolvedValue({
    maxPageSize: 10_000,
    notOlderThan: 31 * 86_400,
  });
  vi.mocked(readGroups).mockResolvedValue([]);
});

describe("CrawlerSyncService.sync", () => {
  it("re-reads the recent days, backfills older ones and keeps only final days as read", async () => {
    vi.mocked(readGroups).mockImplementation(async ({ window }) =>
      "date" in window && window.date === "2026-12-14"
        ? [
            group("/guide/", GPTBOT, 200, 3),
            group("/guide", `${GPTBOT} extra`, 200, 2),
            group("/", "Mozilla/5.0 (Macintosh) Safari/605.1.15"),
          ]
        : [],
    );
    const ctx = context({ readDays: ["2026-12-10"] });
    const result = await CrawlerSyncService.sync(ctx);

    const days = vi
      .mocked(readGroups)
      .mock.calls.map(([input]) =>
        "date" in input.window ? input.window.date : "",
      );
    // Newest first, the already-read 10th skipped, 16 days at most.
    expect(days).toHaveLength(16);
    expect(days.slice(0, 6)).toEqual([
      "2026-12-15",
      "2026-12-14",
      "2026-12-13",
      "2026-12-12",
      "2026-12-11",
      "2026-12-09",
    ]);
    expect(days.at(-1)).toBe("2026-11-29");
    expect(vi.mocked(readGroups).mock.calls[0]?.[0].hosts).toEqual([
      "example.com",
      "www.example.com",
    ]);
    const [, , rows] =
      vi.mocked(CrawlersRepository.replaceDays).mock.calls[0] ?? [];
    expect(rows).toEqual([
      expect.objectContaining({
        date: "2026-12-14",
        path: "/guide",
        bot: "GPTBot",
        operator: "openai",
        botRole: "training",
        statusClass: "2xx",
        requests: 5,
      }),
    ]);
    // Today and yesterday are still settling: not marked read.
    expect(ctx.saveState).toHaveBeenCalledWith({
      zone: { host: "example.com", id: "z1", name: "example.com" },
      // Nov 29 to Dec 13.
      readDays: Array.from({ length: 15 }, (_, day) =>
        utcDay(new Date(Date.UTC(2026, 10, 29 + day))),
      ),
      // The zone keeps 31 days, back to Nov 15: 14 older days still to read.
      olderDaysLeft: 14,
    });
    expect(result.message).toContain("14 older days to read next");
  });

  it("reads a day hour by hour when it overflows a page", async () => {
    vi.mocked(readLimits).mockResolvedValue({
      maxPageSize: 2,
      notOlderThan: 3 * 86_400,
    });
    vi.mocked(readGroups).mockImplementation(async ({ window }) =>
      "date" in window && window.date === "2026-12-13"
        ? [group("/a", GPTBOT), group("/b", GPTBOT)]
        : [],
    );
    await CrawlerSyncService.sync(context());

    const hours = vi
      .mocked(readGroups)
      .mock.calls.filter(([input]) => "from" in input.window);
    expect(hours).toHaveLength(24);
    expect(hours[0]?.[0].window).toEqual({
      from: "2026-12-13T00:00:00.000Z",
      to: "2026-12-13T01:00:00.000Z",
    });
  });
});
