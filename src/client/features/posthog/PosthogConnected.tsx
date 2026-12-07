import * as React from "react";
import { KeyIcon as KeyRound } from "@phosphor-icons/react";
import { Btn, ConfirmAction } from "@/client/components/optic";
import { Input } from "@/client/components/ui/input";
import {
  connectPosthog,
  disconnectPosthog,
  replacePosthogKey,
  setPosthogKeyEvents,
} from "@/serverFunctions/analyticsSource";
import {
  HINT,
  KeyEventPicker,
  LEGEND,
  MutationError,
  useSourceMutation,
  type SourceView,
} from "./posthogUi";

// Fork addition (FORK-CHANGES.md): PostHog connection UI, see
// AnalyticsSourceSection.

export function ConnectedPosthog({
  projectId,
  source,
}: {
  projectId: string;
  source: SourceView;
}) {
  const [keyEvents, setKeyEvents] = React.useState(source.keyEvents);
  const [replacing, setReplacing] = React.useState(false);
  const [confirming, setConfirming] = React.useState(false);
  const [newKey, setNewKey] = React.useState("");
  const newKeyId = React.useId();
  const posthogProjectId = source.posthogProjectId ?? "";
  const saveEvents = useSourceMutation(
    (events: string[]) =>
      setPosthogKeyEvents({ data: { projectId, keyEvents: events } }),
    "Key events saved.",
  );
  const replace = useSourceMutation(
    (apiKey: string) => replacePosthogKey({ data: { projectId, apiKey } }),
    "PostHog key replaced.",
  );
  const importEnv = useSourceMutation(
    () =>
      connectPosthog({
        data: {
          projectId,
          key: { kind: "env" },
          posthogProjectId,
          keyEvents: source.keyEvents,
        },
      }),
    "Key stored encrypted for this project.",
  );
  const disconnect = useSourceMutation(
    () => disconnectPosthog({ data: { projectId } }),
    "PostHog disconnected. This project reads Google Analytics again.",
  );
  const changed =
    keyEvents.length !== source.keyEvents.length ||
    keyEvents.some((name) => !source.keyEvents.includes(name));
  const key = source.key;

  return (
    <div className="flex flex-col gap-5">
      <dl className="grid min-w-0 gap-x-6 gap-y-2 sm:grid-cols-[auto_1fr]">
        <dt className="text-(--o-ink-2)">PostHog project</dt>
        <dd className="font-medium tabular-nums">
          {posthogProjectId}
          {source.posthogTimeZone ? (
            <span className="font-normal text-(--o-ink-2)">
              {" "}
              · days in {source.posthogTimeZone}
            </span>
          ) : null}
        </dd>
        <dt className="text-(--o-ink-2)">API key</dt>
        <dd className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
          {key ? (
            <>
              <KeyRound className="size-3.5 text-(--o-ink-3)" aria-hidden />
              <span className="font-mono">{key.hint}</span>
              <span className="text-(--o-ink-2)">
                {new URL(key.host).host}
                {key.kind === "env"
                  ? " · from the server's .env"
                  : key.projectCount > 1
                    ? ` · shared by ${key.projectCount} projects`
                    : ""}
              </span>
            </>
          ) : (
            <span className="text-(--o-bad)">
              No key: the stored key is gone or can't be decrypted.
            </span>
          )}
        </dd>
      </dl>

      {source.canManage ? (
        <div className="flex flex-wrap items-center justify-end gap-2">
          <Btn
            variant="quiet"
            size="sm"
            className="o-ws-quiet-danger"
            disabled={disconnect.isPending}
            onClick={() => setConfirming(true)}
          >
            Disconnect project
          </Btn>
          {key?.kind === "env" ? (
            <Btn
              size="sm"
              pending={importEnv.isPending}
              onClick={() => importEnv.mutate(undefined)}
            >
              Store this key encrypted
            </Btn>
          ) : null}
          {key?.kind === "stored" || !key ? (
            <Btn
              size="sm"
              aria-expanded={replacing}
              onClick={() => setReplacing((value) => !value)}
            >
              Replace key
            </Btn>
          ) : null}
        </div>
      ) : null}
      {confirming ? (
        <ConfirmAction
          title="Disconnect PostHog?"
          confirmLabel="Disconnect"
          pending={disconnect.isPending}
          onClose={() => setConfirming(false)}
          onConfirm={() =>
            disconnect.mutate(undefined, {
              onSettled: () => setConfirming(false),
            })
          }
        >
          This project goes back to Google Analytics. The key is deleted when no
          other project uses it; the PostHog project ID and key events are kept
          for a later reconnect.
        </ConfirmAction>
      ) : null}
      <MutationError mutation={importEnv} />
      <MutationError mutation={disconnect} />

      {replacing ? (
        <form
          className="rounded-(--o-r-ctl) bg-(--o-fill) p-3"
          onSubmit={(event) => {
            event.preventDefault();
            replace.mutate(newKey, {
              onSuccess: (result) => {
                if (result.ok) {
                  setReplacing(false);
                  setNewKey("");
                }
              },
            });
          }}
        >
          <label htmlFor={newKeyId} className={`block ${LEGEND}`}>
            New personal API key
          </label>
          <Input
            id={newKeyId}
            type="password"
            className="font-mono"
            autoComplete="off"
            placeholder="phx_…"
            value={newKey}
            onChange={(event) => setNewKey(event.target.value)}
          />
          <p className={HINT}>
            Checked against project {posthogProjectId} first.
            {key?.kind === "stored" && key.projectCount > 1
              ? ` All ${key.projectCount} projects sharing this key switch to the new one.`
              : ""}
          </p>
          <MutationError mutation={replace} />
          <div className="mt-3 flex justify-end gap-2">
            <Btn variant="quiet" size="sm" onClick={() => setReplacing(false)}>
              Cancel
            </Btn>
            <Btn
              type="submit"
              variant="primary"
              size="sm"
              pending={replace.isPending}
              disabled={newKey.trim().length < 20}
            >
              Replace key
            </Btn>
          </div>
        </form>
      ) : null}

      <KeyEventPicker
        projectId={projectId}
        keyRef={{ kind: "project" }}
        posthogProjectId={posthogProjectId}
        selected={keyEvents}
        onChange={setKeyEvents}
        disabled={!source.canManage}
      />
      <MutationError mutation={saveEvents} />
      {source.canManage ? (
        <Btn
          variant="primary"
          size="sm"
          className="self-end"
          pending={saveEvents.isPending}
          disabled={!changed}
          onClick={() => saveEvents.mutate(keyEvents)}
        >
          Save key events
        </Btn>
      ) : null}
    </div>
  );
}
