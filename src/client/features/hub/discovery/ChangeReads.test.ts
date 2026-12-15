import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import type { ChangeRead } from "@/server/features/hub/discovery/changeRead";
import { ChangeReads } from "./ChangeReads";

// The drawer's queries import server functions, which need the Worker.
vi.mock("@/serverFunctions/hub-discovery", () => ({}));

/** A 28-day read of a page with no comparable pages. */
function read(totalBefore: number, totalAfter: number): ChangeRead {
  const change = totalBefore > 0 ? totalAfter / totalBefore - 1 : null;
  return {
    date: "2026-11-01",
    controlCount: 0,
    confidence: change === null ? "none" : "low",
    reasons: change === null ? ["No search clicks before the change."] : [],
    windows: [
      {
        days: 28,
        daysAfter: 28,
        page: {
          before: totalBefore / 28,
          after: totalAfter / 28,
          change,
          totalBefore,
          totalAfter,
        },
        controls: { before: 0, after: 0, change: null },
        effect: change,
        placebo: null,
      },
    ],
  };
}

function render(entry: ChangeRead) {
  return renderToStaticMarkup(
    createElement(ChangeReads, {
      changes: {
        dates: [{ date: "2026-11-01", titles: ["Release 619a082"] }],
        chosen: "2026-11-01",
        reads: [
          {
            metric: "search clicks",
            source: "Search Console",
            read: entry,
            summary: "",
          },
        ],
      },
      change: null,
      onChange: () => {},
    }),
  );
}

// 2 clicks before and 15 after would read "+650%".
it("gives counts, not a percent, when the page had little before", () => {
  const html = render(read(2, 15));
  expect(html).toContain("2 in the 28 days before, 15 in the 28 days after");
  expect(html).not.toMatch(/[+−]\d+%/);
});

it("gives a percent once the page had enough before", () => {
  expect(render(read(40, 60))).toContain("Search clicks went +50%");
});

it("says plainly when there is nothing to judge", () => {
  const html = render(read(0, 15));
  expect(html).toContain("Not enough data to judge");
  expect(html).not.toContain("none confidence");
});
