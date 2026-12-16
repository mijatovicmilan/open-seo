import type { ComponentType } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ArrowClockwiseIcon, PlugsIcon } from "@phosphor-icons/react";
import { toast } from "sonner";
import {
  Btn,
  btnClass,
  Panel,
  SectionMessage,
} from "@/client/components/optic";
import { hubSourcesQueryKey, type HubSource } from "../hubQueries";
import { refreshHubConnector } from "@/serverFunctions/hub";

// Seenly growth hub, area F (Quality): the states a Quality section shows
// instead of its data: a source not connected yet (while another one is),
// the first run still to come, and a run that failed before any data.

type Icon = ComponentType<{ "aria-hidden"?: boolean }>;

const sourcesHref = (projectId: string) =>
  `/p/${projectId}/settings/integrations#sources`;

export function ConnectPanel({
  projectId,
  source,
  icon,
  title,
}: {
  projectId: string;
  source: HubSource | undefined;
  icon: Icon;
  title: string;
}) {
  if (!source?.available) return null;
  const need = source.enabled ? source.needs[0] : undefined;
  return (
    <Panel>
      <SectionMessage
        icon={icon}
        title={title}
        actions={
          <Link to={sourcesHref(projectId)} className={btnClass("secondary")}>
            <PlugsIcon aria-hidden />
            {need ? "Fix it" : `Connect ${source.label}`}
          </Link>
        }
      >
        {need ? need.message : source.description}
      </SectionMessage>
    </Panel>
  );
}

function RefreshButton({
  projectId,
  source,
}: {
  projectId: string;
  source: HubSource;
}) {
  const queryClient = useQueryClient();
  const refresh = useMutation({
    mutationFn: () =>
      refreshHubConnector({ data: { projectId, connector: source.id } }),
    onSuccess: (result) => {
      void queryClient.invalidateQueries({
        queryKey: hubSourcesQueryKey(projectId),
      });
      void queryClient.invalidateQueries({
        queryKey: ["hubQuality", projectId],
      });
      if (!result.ok) {
        toast.error(result.message ?? `${source.label} could not run.`);
      }
    },
  });
  return (
    <Btn
      icon={<ArrowClockwiseIcon aria-hidden />}
      pending={refresh.isPending}
      onClick={() => refresh.mutate()}
    >
      {refresh.isPending ? "Checking" : "Check now"}
    </Btn>
  );
}

/** The section's message when it has no data to show yet; null once it
 *  has data or its last run says there is none (the caller explains). */
export function RunState({
  projectId,
  source,
  icon,
  hasData,
}: {
  projectId: string;
  source: HubSource;
  icon: Icon;
  hasData: boolean;
}) {
  if (hasData) return null;
  const run = source.lastRun;
  if (!run || run.status === "running") {
    return (
      <SectionMessage
        icon={icon}
        divider
        title={
          run
            ? `${source.label} is reading now`
            : `${source.label} has not run yet`
        }
        actions={
          run ? null : <RefreshButton projectId={projectId} source={source} />
        }
      >
        {run
          ? "The numbers appear here when it finishes."
          : `It runs ${source.cadence.toLowerCase()} on its own, or check now.`}
      </SectionMessage>
    );
  }
  if (run.status === "error") {
    return (
      <SectionMessage
        icon={icon}
        tone="bad"
        divider
        title={`${source.label} could not read`}
        actions={
          <>
            <RefreshButton projectId={projectId} source={source} />
            <Link to={sourcesHref(projectId)} className={btnClass("quiet")}>
              Open Sources
            </Link>
          </>
        }
      >
        {run.message ?? "The last run failed."}
      </SectionMessage>
    );
  }
  return null;
}
