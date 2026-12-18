import { describe, expect, it } from "vitest";
import { measureJourney } from "./website";

describe("website funnels", () => {
  it("counts each session once, requiring steps in order even after an earlier out-of-order click", () => {
    const steps = [
      "$pageview",
      "website_tool_used",
      "website_web_app_clicked",
    ] as const;
    expect(
      measureJourney(steps, [
        ["s1", steps[0]],
        ["s1", steps[2]],
        ["s1", steps[1]],
        ["s1", steps[2]],
        ["s1", steps[2]],
        ["s2", steps[1]],
        ["s2", steps[0]],
        ["s2", steps[2]],
        ["s3", steps[0]],
        ["s3", steps[1]],
      ]),
    ).toEqual([3, 2, 1]);
  });
});
