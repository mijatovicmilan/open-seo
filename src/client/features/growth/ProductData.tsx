import { useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ChartBarIcon, UploadSimpleIcon } from "@phosphor-icons/react";
import {
  Btn,
  btnClass,
  Panel,
  PanelHead,
  SectionMessage,
} from "@/client/components/optic";
import { activitySnapshot } from "@/types/schemas/growth";
import { snapshotKey, useActivity } from "./activity";

export function ProductData({ projectId }: { projectId: string }) {
  const { supported, remote, local, error } = useActivity(projectId);
  const client = useQueryClient();
  const file = useRef<HTMLInputElement>(null);
  const [problem, setProblem] = useState("");
  if (!supported) return null;
  async function update(input: File | null) {
    setProblem("");
    try {
      if (input) {
        if (input.size > 2_000_000) throw new Error();
        const report = activitySnapshot.parse(JSON.parse(await input.text()));
        localStorage.setItem(snapshotKey(projectId), JSON.stringify(report));
        client.setQueryData(["activityFile", projectId], report);
      } else {
        localStorage.removeItem(snapshotKey(projectId));
        client.setQueryData(["activityFile", projectId], null);
      }
    } catch {
      setProblem(
        "Use a Weight Tracker activity JSON report under 2 MB with internal accounts excluded. Check that browser storage is enabled.",
      );
    }
  }
  return (
    <Panel>
      <PanelHead
        title="Weight Tracker activity"
        actions={
          remote ? <span className="text-(--o-good)">Connected</span> : null
        }
      />
      <div className="o-growth-body">
        {error ? <p role="alert">{error}</p> : null}
        {remote ? (
          <p>
            Reading aggregate activity directly from Weight Tracker. Updated{" "}
            {new Date(remote.generatedAt).toLocaleString()}.
          </p>
        ) : (
          <>
            <p>
              Sign in to Weight Tracker Operations and open the{" "}
              <a
                className="underline"
                href="https://ops.weightracker.app/api/activity?days=30&metric=all&includeInternal=false"
                target="_blank"
                rel="noreferrer"
              >
                30-day report
              </a>
              . Save the JSON file locally and import it here. Keep the file
              private because it includes recent app events. Seenly stores only
              the summary in this browser. Import a fresh file to update it.
            </p>
            <input
              hidden
              ref={file}
              type="file"
              accept=".json,application/json"
              onChange={(event) => {
                const selected = event.target.files?.[0];
                event.target.value = "";
                if (selected) void update(selected);
              }}
            />
            <div>
              <Btn
                size="sm"
                icon={<UploadSimpleIcon aria-hidden />}
                onClick={() => file.current?.click()}
              >
                {local ? "Replace report" : "Import report"}
              </Btn>
            </div>
          </>
        )}
        {local ? (
          <div className="o-growth-row">
            <span>
              Saved report · {local.periodDays} days through{" "}
              {local.generatedAt.slice(0, 10)}
            </span>
            <Btn size="sm" variant="quiet" onClick={() => void update(null)}>
              Remove
            </Btn>
          </div>
        ) : null}
        {problem ? <p role="alert">{problem}</p> : null}
      </div>
    </Panel>
  );
}

export function ProductSetup({
  projectId,
  retention = false,
}: {
  projectId: string;
  retention?: boolean;
}) {
  const { supported, error } = useActivity(projectId);
  return (
    <Panel>
      <SectionMessage
        size="page"
        icon={ChartBarIcon}
        title={
          retention
            ? "App retention data unavailable"
            : "App activity data unavailable"
        }
        actions={
          <Link
            className={btnClass("primary")}
            to="/p/$projectId/sources"
            params={{ projectId }}
          >
            {supported ? "Open activity import" : "Data sources"}
          </Link>
        }
      >
        {error ??
          (supported
            ? "PostHog signups alone cannot show who returned. Import the Weight Tracker activity report to see app usage and retention."
            : "This project has no supported product activity feed yet. Website traffic and app usage are measured separately.")}
      </SectionMessage>
    </Panel>
  );
}
