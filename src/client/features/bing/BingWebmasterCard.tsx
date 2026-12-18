import * as React from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { KeyIcon as KeyRound } from "@phosphor-icons/react";
import { Btn, ConfirmAction, Panel } from "@/client/components/optic";
import { SafeExternalLink } from "@/client/components/SafeExternalLink";
import { Input } from "@/client/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/client/components/ui/select";
import { Note } from "@/client/features/settings/optic/layout";
import { getStandardErrorMessage } from "@/client/lib/error-messages";
import { BingDataSummary } from "./BingDataSummary";
import {
  HINT,
  KeyChoices,
  LEGEND,
  MutationError,
  useSourceMutation,
} from "@/client/features/posthog/posthogUi";
import {
  connectBing,
  disconnectBing,
  getBingConnection,
  listBingSites,
  replaceBingKey,
} from "@/serverFunctions/bing";

// Fork addition (FORK-CHANGES.md): connect a project to a Bing Webmaster
// Tools site with an API key stored encrypted per organization.

type View = Awaited<ReturnType<typeof getBingConnection>>;
type KeyRef =
  | { kind: "new"; apiKey: string }
  | { kind: "existing"; id: string };

const BING_API_ACCESS_URL = "https://www.bing.com/webmasters/settings/api";
const MIN_KEY_LENGTH = 16;

export function BingWebmasterCard({ projectId }: { projectId: string }) {
  const titleId = React.useId();
  const viewQuery = useQuery({
    queryKey: ["bingConnection", projectId],
    queryFn: () => getBingConnection({ data: { projectId } }),
    staleTime: 60_000,
  });
  const view = viewQuery.data;
  const connected = Boolean(view?.connection);

  return (
    <Panel className="o-ws-gcard" labelledBy={titleId}>
      <header className="o-ws-gcard-head">
        <h2 className="o-panel-title" id={titleId}>
          Bing Webmaster Tools
        </h2>
        {view ? (
          <span
            className="o-ws-status"
            data-tone={connected ? "ok" : undefined}
          >
            {connected ? "Connected" : "Not connected"}
          </span>
        ) : null}
      </header>
      <div className="o-ws-gcard-body">
        {viewQuery.isError ? (
          <Note tone="bad">{getStandardErrorMessage(viewQuery.error)}</Note>
        ) : !view ? (
          <div
            role="status"
            aria-label="Loading Bing connection"
            className="o-ws-gcard-wait"
          >
            <span className="o-ghost" style={{ width: "62%" }} />
            <span className="o-ghost" style={{ width: 120, height: 28 }} />
          </div>
        ) : view.connection ? (
          <ConnectedBing projectId={projectId} view={view} />
        ) : (
          <ConnectBing projectId={projectId} view={view} />
        )}
        {view && !view.canManage ? (
          <p className="o-ws-gcard-hint">
            Ask an organization owner or admin to connect this project to Bing.
          </p>
        ) : null}
        <p className="text-xs leading-4 text-(--o-ink-3)">
          Read with a Bing Webmaster Tools API key. One key covers every site
          its Bing account has verified, so projects can share it; it is stored
          encrypted and shown only as its last four characters.
        </p>
      </div>
    </Panel>
  );
}

function ConnectBing({ projectId, view }: { projectId: string; view: View }) {
  const [choice, setChoice] = React.useState(
    view.savedKeys[0] ? `existing:${view.savedKeys[0].id}` : "new",
  );
  const [apiKey, setApiKey] = React.useState("");
  const [checkedRef, setCheckedRef] = React.useState<KeyRef | null>(null);
  const [siteUrl, setSiteUrl] = React.useState<string | null>(null);

  const keyRef: KeyRef =
    choice === "new"
      ? { kind: "new", apiKey: apiKey.trim() }
      : { kind: "existing", id: choice.slice("existing:".length) };
  const sites = useMutation({
    mutationFn: (ref: KeyRef) =>
      listBingSites({ data: { projectId, key: ref } }),
    onSuccess: (result, ref) => {
      setCheckedRef(result.ok ? ref : null);
      if (!result.ok) return;
      const match = result.value.find(
        (site) => site.verified && site.matchesProject,
      );
      setSiteUrl(match?.url ?? null);
    },
  });
  const connect = useSourceMutation(
    () =>
      connectBing({
        data: { projectId, key: checkedRef ?? keyRef, siteUrl: siteUrl ?? "" },
      }),
    "This project is connected to Bing Webmaster Tools.",
  );
  const listed = sites.data?.ok ? sites.data.value : [];
  const reset = () => {
    setCheckedRef(null);
    setSiteUrl(null);
    sites.reset();
  };

  return (
    <div className="flex flex-col gap-5">
      <fieldset className="min-w-0 space-y-3" disabled={!view.canManage}>
        <legend className={LEGEND}>1. API key</legend>
        {view.savedKeys.length > 0 ? (
          <KeyChoices
            label="Bing API key"
            value={choice}
            onChange={(value) => {
              setChoice(value);
              reset();
            }}
            disabled={!view.canManage}
            options={[
              ...view.savedKeys.map((saved) => ({
                value: `existing:${saved.id}`,
                label: (
                  <>
                    Use existing key{" "}
                    <span className="font-mono">{saved.hint}</span>
                  </>
                ),
                hint:
                  saved.projectCount > 0
                    ? `Used by ${saved.projectCount} project${saved.projectCount === 1 ? "" : "s"}`
                    : undefined,
              })),
              { value: "new", label: "Paste a new API key" },
            ]}
          />
        ) : null}
        {choice === "new" ? (
          <div>
            <Input
              type="password"
              className="max-w-md font-mono"
              autoComplete="off"
              placeholder="Bing Webmaster API key"
              aria-label="Bing Webmaster API key"
              value={apiKey}
              onChange={(event) => {
                setApiKey(event.target.value);
                reset();
              }}
            />
            <p className={`${HINT} pl-2.5`}>
              In{" "}
              <SafeExternalLink
                url={BING_API_ACCESS_URL}
                label="Bing Webmaster Tools → Settings → API access"
                className="inline-flex items-center gap-1 text-(--o-accent-text) hover:underline"
              />
              , generate an API key and paste it here.
            </p>
          </div>
        ) : null}
        <Btn
          size="sm"
          pending={sites.isPending}
          disabled={
            keyRef.kind === "new" && keyRef.apiKey.length < MIN_KEY_LENGTH
          }
          onClick={() => sites.mutate(keyRef)}
        >
          Check key
        </Btn>
        <MutationError mutation={sites} />
      </fieldset>

      {checkedRef ? (
        <fieldset className="min-w-0 space-y-3" disabled={!view.canManage}>
          <legend className={LEGEND}>2. Site</legend>
          {listed.length === 0 ? (
            <p className="text-(--o-ink-2)">
              The key works, but its Bing account has no sites. Add and verify
              the site in Bing Webmaster Tools (importing it from Google Search
              Console is the quickest way), then check again.
            </p>
          ) : (
            <Select
              items={listed.map((site) => ({
                value: site.url,
                label: site.url,
              }))}
              value={siteUrl}
              onValueChange={(value) => setSiteUrl(value ?? null)}
              disabled={!view.canManage}
            >
              <SelectTrigger className="w-full max-w-md" aria-label="Bing site">
                <SelectValue placeholder="Choose a site…" />
              </SelectTrigger>
              <SelectContent>
                {listed.map((site) => (
                  <SelectItem
                    key={site.url}
                    value={site.url}
                    disabled={!site.verified}
                  >
                    {site.url}
                    {!site.verified ? " (not verified)" : ""}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
          <MutationError mutation={connect} />
          <Btn
            variant="primary"
            size="sm"
            pending={connect.isPending}
            disabled={!siteUrl || !view.canManage}
            onClick={() => connect.mutate(undefined)}
          >
            Connect Bing
          </Btn>
        </fieldset>
      ) : null}
    </div>
  );
}

function ConnectedBing({ projectId, view }: { projectId: string; view: View }) {
  const [replacing, setReplacing] = React.useState(false);
  const [confirming, setConfirming] = React.useState(false);
  const [newKey, setNewKey] = React.useState("");
  const newKeyId = React.useId();
  const replace = useSourceMutation(
    (apiKey: string) => replaceBingKey({ data: { projectId, apiKey } }),
    "Bing key replaced.",
  );
  const disconnect = useSourceMutation(
    () => disconnectBing({ data: { projectId } }),
    "Bing disconnected.",
  );
  const connection = view.connection;
  if (!connection) return null;

  return (
    <div className="flex flex-col gap-5">
      <dl className="grid min-w-0 gap-x-6 gap-y-2 sm:grid-cols-[auto_1fr]">
        <dt className="text-(--o-ink-2)">Site</dt>
        <dd className="min-w-0 font-medium break-all">{connection.siteUrl}</dd>
        <dt className="text-(--o-ink-2)">API key</dt>
        <dd className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
          <KeyRound className="size-3.5 text-(--o-ink-3)" aria-hidden />
          <span className="font-mono">{connection.keyHint}</span>
          {connection.projectCount > 1 ? (
            <span className="text-(--o-ink-2)">
              shared by {connection.projectCount} projects
            </span>
          ) : null}
        </dd>
      </dl>

      {view.canManage ? (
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
          <Btn
            size="sm"
            aria-expanded={replacing}
            onClick={() => setReplacing((value) => !value)}
          >
            Replace key
          </Btn>
        </div>
      ) : null}
      {confirming ? (
        <ConfirmAction
          title="Disconnect Bing?"
          confirmLabel="Disconnect"
          pending={disconnect.isPending}
          onClose={() => setConfirming(false)}
          onConfirm={() =>
            disconnect.mutate(undefined, {
              onSettled: () => setConfirming(false),
            })
          }
        >
          The key is deleted when no other project uses it.
        </ConfirmAction>
      ) : null}
      <MutationError mutation={disconnect} />

      {replacing ? (
        <form
          className="rounded-(--o-r-ctl) bg-(--o-fill) p-3"
          onSubmit={(event) => {
            event.preventDefault();
            replace.mutate(newKey, {
              onSuccess: (result) => {
                if (!result.ok) return;
                setReplacing(false);
                setNewKey("");
              },
            });
          }}
        >
          <label htmlFor={newKeyId} className={`block ${LEGEND}`}>
            New API key
          </label>
          <Input
            id={newKeyId}
            type="password"
            className="font-mono"
            autoComplete="off"
            value={newKey}
            onChange={(event) => setNewKey(event.target.value)}
          />
          <p className={HINT}>
            Checked against {connection.siteUrl} first.
            {connection.projectCount > 1
              ? ` All ${connection.projectCount} projects sharing this key switch to the new one.`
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
              disabled={newKey.trim().length < MIN_KEY_LENGTH}
            >
              Replace key
            </Btn>
          </div>
        </form>
      ) : null}

      <BingDataSummary projectId={projectId} />
    </div>
  );
}
