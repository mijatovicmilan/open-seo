import { describe, expect, it } from "vitest";
import {
  attributeSignups,
  NO_CLICK_PREFIX,
  type JoinedSignup,
} from "./attribution";

const click = {
  clickedAt: "2026-12-01T10:00:00.000Z",
  path: "/pricing",
  landingPath: "/guides/x",
  channel: "AI Assistant",
};

const signup = (overrides: Partial<JoinedSignup>): JoinedSignup => ({
  clickId: "c1",
  createdAt: "2026-12-01T10:05:00.000Z",
  ...click,
  ...overrides,
});

describe("attributeSignups", () => {
  it("credits a signup to its click's entry channel, landing page and clicked page", () => {
    const result = attributeSignups(
      [signup({})],
      [
        {
          path: "/pricing",
          landingPath: "/guides/x",
          channel: "AI Assistant",
          clicks: 3,
        },
      ],
    );
    expect(result.byChannel).toEqual([
      { key: "AI Assistant", clicks: 3, signups: 1 },
    ]);
    expect(result.byPage.first).toEqual([
      { key: "/guides/x", clicks: 3, signups: 1 },
    ]);
    expect(result.byPage.last).toEqual([
      { key: "/pricing", clicks: 3, signups: 1 },
    ]);
  });

  it("counts a signup with no click in the 7 days before it as Unknown, and says why", () => {
    const result = attributeSignups(
      [
        // Exactly 7 days after the click: still credited.
        signup({ clickId: "c1", createdAt: "2026-12-08T10:00:00.000Z" }),
        signup({ clickId: "c2", createdAt: "2026-12-08T10:00:01.000Z" }),
        signup({
          clickId: "c3",
          clickedAt: null,
          path: null,
          landingPath: null,
          channel: null,
        }),
        signup({
          clickId: `${NO_CLICK_PREFIX}person-1`,
          clickedAt: null,
          path: null,
          landingPath: null,
          channel: null,
        }),
      ],
      [],
    );
    expect(result).toMatchObject({
      signups: 4,
      matched: 1,
      unmatched: 2,
      noClickId: 1,
    });
    expect(result.byChannel).toEqual([
      { key: "Unknown", clicks: 0, signups: 3 },
      { key: "AI Assistant", clicks: 0, signups: 1 },
    ]);
    expect(result.byPage.first[0]).toEqual({
      key: null,
      clicks: 0,
      signups: 3,
    });
  });
});
