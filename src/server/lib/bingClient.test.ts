import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BingApiError, getBingTraffic, listBingSites } from "./bingClient";

const fetchMock = vi.fn<typeof fetch>();
const KEY = "a1b2c3d4e5f60718293a4b5c6d7e8f90";

describe("bingClient", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", fetchMock);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("reads Bing's dates as days in the zone Bing gave, dropping empty ones", async () => {
    fetchMock.mockResolvedValue(
      Response.json({
        d: [
          // Midnight Pacific daylight time is 07:00 UTC the same day.
          { Date: "/Date(1316156400000-0700)/", Clicks: 15, Impressions: 100 },
          { Date: "/Date(-62135568000000)/", Clicks: 0, Impressions: 0 },
        ],
      }),
    );

    await expect(getBingTraffic(KEY, "https://example.com/")).resolves.toEqual([
      { date: "2011-09-16", clicks: 15, impressions: 100 },
    ]);
  });

  it("reports a rejected key by Bing's error code without the key", async () => {
    fetchMock.mockResolvedValue(
      Response.json(
        { ErrorCode: 3, Message: "ERROR!!! InvalidApiKey" },
        { status: 400 },
      ),
    );

    const error = await listBingSites(KEY).catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(BingApiError);
    expect(error).toMatchObject({
      status: 400,
      code: 3,
      message: "InvalidApiKey",
    });
    expect(JSON.stringify(error) + String(error)).not.toContain(KEY);
  });
});
