import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { FunnelSimpleIcon, PlusIcon, XIcon } from "@phosphor-icons/react";
import {
  Btn,
  Panel,
  PanelHead,
  Seg,
  SectionMessage,
  btnClass,
} from "@/client/components/optic";
import {
  journeyInput,
  webEvent,
  webEvents,
  type WebEvent,
} from "@/types/schemas/growth";
import { runWebJourney } from "@/serverFunctions/growth";
import { hubSourcesOptions } from "../hub/hubQueries";
import { projectsQueryOptions } from "../projects/projectQueries";
import { Counts } from "./ActivityPanels";
import { fmtShare } from "../hub/viz/format";

function initialSteps(projectId: string, tiny: boolean) {
  const defaults: WebEvent[] = tiny
    ? ["$pageview", "cta_clicked"]
    : ["$pageview", "website_tool_used", "website_web_app_clicked"];
  try {
    const result = journeyInput.safeParse(
      JSON.parse(localStorage.getItem("seenly-journey:" + projectId) ?? "null"),
    );
    if (result.success && result.data.projectId === projectId)
      return result.data;
  } catch {
    /* Storage disabled. The builder still works. */
  }
  return { projectId, steps: defaults, days: 28 as const };
}

function Builder({ projectId, tiny }: { projectId: string; tiny: boolean }) {
  const [draft, setDraft] = useState(() => initialSteps(projectId, tiny));
  const [saved, save] = useState("");
  const query = useMutation({
    mutationFn: () => runWebJourney({ data: draft }),
  });
  const { steps, days } = draft;
  function change(next: Partial<typeof draft>) {
    setDraft({ ...draft, ...next });
    query.reset();
    save("");
  }
  const counts = query.data?.ok ? query.data.value : null;
  function remember() {
    try {
      localStorage.setItem(
        "seenly-journey:" + projectId,
        JSON.stringify(draft),
      );
      save("Saved as this project’s default in this browser.");
    } catch {
      save("Enable browser storage to save this funnel.");
    }
  }
  return (
    <Panel>
      <PanelHead
        title="Website funnel"
        actions={
          <Seg
            size="sm"
            label="Website period"
            value={days}
            onChange={(period) => change({ days: period })}
            options={([7, 28, 90] as const).map((value) => ({
              value,
              label: value + " days",
            }))}
          />
        }
      />
      <div className="o-growth-body">
        <p>
          Count sessions that took these steps in order on your website. Each
          session counts once.
        </p>
        <div className="o-journey-steps">
          {steps.map((step, index) => (
            <label key={index}>
              <span>{index + 1}</span>
              <select
                aria-label={"Step " + (index + 1)}
                disabled={query.isPending}
                value={step}
                onChange={(event) => {
                  const value = webEvent.parse(event.target.value);
                  change({
                    steps: steps.map((s, i) => (i === index ? value : s)),
                  });
                }}
              >
                {webEvent.options.map((value) => (
                  <option value={value} key={value}>
                    {webEvents[value]}
                  </option>
                ))}
              </select>
              {steps.length > 2 ? (
                <button
                  className="o-btn o-btn-quiet o-icon-btn"
                  type="button"
                  aria-label={"Remove step " + (index + 1)}
                  onClick={() =>
                    change({ steps: steps.filter((_, i) => index !== i) })
                  }
                >
                  <XIcon aria-hidden />
                </button>
              ) : null}
            </label>
          ))}
        </div>
        <div className="o-growth-actions">
          <Btn
            variant="primary"
            size="sm"
            pending={query.isPending}
            onClick={() => query.mutate()}
          >
            Run funnel
          </Btn>
          {steps.length < 5 ? (
            <Btn
              size="sm"
              icon={<PlusIcon aria-hidden />}
              onClick={() => change({ steps: [...steps, "$pageview"] })}
            >
              Add step
            </Btn>
          ) : null}
          <Btn size="sm" variant="quiet" onClick={remember}>
            Save as default
          </Btn>
        </div>
        {saved ? <small role="status">{saved}</small> : null}
        {query.isError || (query.data && !query.data.ok) ? (
          <p role="alert">
            {query.data && !query.data.ok
              ? query.data.message
              : "The PostHog query failed. Check the connection and retry."}
          </p>
        ) : null}
        {counts ? (
          <strong role="status">
            {counts[0]
              ? fmtShare(counts.at(-1) ?? 0, counts[0]) + " completed all steps"
              : "No sessions matched the first step. Check that the event is tracked."}
          </strong>
        ) : null}
      </div>
      {counts?.[0] ? (
        <Counts
          rows={steps.map((step, i) => ({
            key: String(i),
            label: webEvents[step],
            count: counts[i] ?? 0,
            eligible: counts[Math.max(0, i - 1)] ?? 0,
          }))}
        />
      ) : null}
    </Panel>
  );
}

export function WebJourney({ projectId }: { projectId: string }) {
  const hub = useQuery(hubSourcesOptions(projectId));
  const projects = useQuery(projectsQueryOptions());
  const tiny =
    projects.data?.find((p) => p.id === projectId)?.domain === "tinythen.com";
  if (hub.isPending || projects.isPending) return null;
  if (!hub.data?.sources.some((s) => s.id === "posthog_traffic" && s.connected))
    return (
      <Panel>
        <SectionMessage
          size="page"
          icon={FunnelSimpleIcon}
          title="Connect website activity"
          actions={
            <Link
              to="/p/$projectId/settings/integrations"
              params={{ projectId }}
              className={btnClass("primary")}
            >
              Open integrations
            </Link>
          }
        >
          Connect PostHog to compare actions within one website visit.
        </SectionMessage>
      </Panel>
    );
  return <Builder projectId={projectId} key={projectId} tiny={tiny} />;
}
