import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { GrowthService } from "./GrowthService";
import { getOptionalEnvValue } from "@/server/lib/runtime-env";
import { getActivePosthogSource } from "@/server/features/posthog/services/posthogSource";
import { runHogql } from "@/server/lib/posthogClient";
import { HOGQL_ROW_CAP } from "../traffic/trafficQueries";

vi.mock("@/server/lib/runtime-env", () => ({ getOptionalEnvValue: vi.fn() }));
vi.mock("@/server/features/posthog/services/posthogSource", () => ({
  getActivePosthogSource: vi.fn(),
}));
vi.mock("@/server/lib/posthogClient", () => ({ runHogql: vi.fn() }));
vi.mock("../traffic/trafficSync", () => ({ setupError: vi.fn() }));
const project = { id: "wt", domain: "weightracker.app" };
const env: Record<string, string> = {
  AUTH_MODE: "local_noauth",
  SEENLY_WT_PROJECT_ID: project.id,
  SEENLY_WT_ACTIVITY_TOKEN: "example",
};
beforeEach(() => {
  vi.mocked(getOptionalEnvValue).mockImplementation(async (key) => env[key]);
  vi.stubGlobal("fetch", vi.fn());
});
afterEach(() => vi.unstubAllGlobals());

it.each([
  { ...project, id: "another" },
  { ...project, domain: "another.example" },
])("cannot read a different project’s activity (%o)", async (other) => {
  expect(await GrowthService.activity(other, 30)).toBeNull();
  expect(fetch).not.toHaveBeenCalled();
});
it("keeps the operations connection out of hosted projects", async () => {
  vi.mocked(getOptionalEnvValue).mockImplementation(async (key) =>
    key === "AUTH_MODE" ? "hosted" : env[key],
  );
  expect(await GrowthService.activity(project, 30)).toBeNull();
  expect(fetch).not.toHaveBeenCalled();
});
it("restricts reads to the aggregate endpoint and rejects an invalid report", async () => {
  vi.mocked(fetch).mockResolvedValueOnce(
    Response.json({ recent: [{ email: "private@example.invalid" }] }),
  );
  await expect(GrowthService.activity(project, 7)).rejects.toThrow(
    "Weight Tracker activity is unavailable",
  );
  expect(fetch).toHaveBeenCalledWith(
    "https://api.weightracker.app/internal/operations-summary?days=7",
    expect.objectContaining({ redirect: "manual" }),
  );
});
it("refuses a redirect without reading it", async () => {
  const redirect = new Response("{}", {
    status: 302,
    headers: { Location: "https://elsewhere.example/" },
  });
  const read = vi.spyOn(redirect, "json");
  vi.mocked(fetch).mockResolvedValueOnce(redirect);
  await expect(GrowthService.activity(project, 30)).rejects.toThrow(
    "Weight Tracker activity is unavailable",
  );
  expect(read).not.toHaveBeenCalled();
});
it("withholds a funnel if the event response may be truncated", async () => {
  vi.mocked(getActivePosthogSource).mockResolvedValueOnce({
    posthogProjectId: "1",
    keyEvents: [],
    timeZone: "UTC",
    credential: { host: "https://us.posthog.com", apiKey: "example" },
  });
  vi.mocked(runHogql).mockResolvedValueOnce({
    rows: Array.from({ length: HOGQL_ROW_CAP }, () => ["session", "$pageview"]),
    columns: [],
    timeZone: "UTC",
  });
  await expect(
    GrowthService.journey(project, 7, ["$pageview", "cta_clicked"]),
  ).rejects.toThrow("Too many events");
});
