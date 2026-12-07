import * as React from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { KeyIcon as KeyRound } from "@phosphor-icons/react";
import { CardShell } from "@/client/components/CardShell";
import { ConfirmDialog } from "@/client/components/ConfirmDialog";
import { PermissionHint } from "@/client/components/PermissionHint";
import { SafeExternalLink } from "@/client/components/SafeExternalLink";
import { Badge } from "@/client/components/ui/badge";
import { Button } from "@/client/components/ui/button";
import { Input } from "@/client/components/ui/input";
import { Label } from "@/client/components/ui/label";
import { RadioGroup } from "@/client/components/ui/radio-group";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/client/components/ui/select";
import { Skeleton } from "@/client/components/ui/skeleton";
import { getStandardErrorMessage } from "@/client/lib/error-messages";
import { BingDataSummary } from "./BingDataSummary";
import {
  KeyOption,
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
  const viewQuery = useQuery({
    queryKey: ["bingConnection", projectId],
    queryFn: () => getBingConnection({ data: { projectId } }),
    staleTime: 60_000,
  });
  const view = viewQuery.data;
  const connected = Boolean(view?.connection);

  return (
    <CardShell
      title="Bing Webmaster Tools"
      action={
        view ? (
          <Badge variant={connected ? "success" : "outline"}>
            <span className="size-1.5 rounded-full bg-current" />
            {connected ? "Connected" : "Not connected"}
          </Badge>
        ) : null
      }
    >
      {viewQuery.isError ? (
        <p role="alert" className="text-sm text-destructive">
          {getStandardErrorMessage(viewQuery.error)}
        </p>
      ) : !view ? (
        <div
          role="status"
          aria-label="Loading Bing connection"
          className="space-y-3"
        >
          <Skeleton className="h-4 w-2/3" />
          <Skeleton className="h-9 w-24" />
        </div>
      ) : (
        <>
          {!view.canManage ? (
            <PermissionHint
              action="connect this project to Bing"
              className="mb-4"
            />
          ) : null}
          {view.connection ? (
            <ConnectedBing projectId={projectId} view={view} />
          ) : (
            <ConnectBing projectId={projectId} view={view} />
          )}
        </>
      )}
      <p className="mt-5 text-xs text-muted-foreground">
        Read with a Bing Webmaster Tools API key. One key covers every site its
        Bing account has verified, so projects can share it; it is stored
        encrypted and shown only as its last four characters.
      </p>
    </CardShell>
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
    <div className="space-y-5">
      <fieldset className="min-w-0 space-y-2" disabled={!view.canManage}>
        <legend className="text-sm font-medium">1. API key</legend>
        {view.savedKeys.length > 0 ? (
          <RadioGroup
            aria-label="Bing API key"
            value={choice}
            onValueChange={(value) => {
              if (typeof value !== "string") return;
              setChoice(value);
              reset();
            }}
            disabled={!view.canManage}
          >
            {view.savedKeys.map((saved) => (
              <KeyOption key={saved.id} value={`existing:${saved.id}`}>
                Use existing key <span className="font-mono">{saved.hint}</span>
                {saved.projectCount > 0 ? (
                  <span className="text-muted-foreground">
                    {" "}
                    · used by {saved.projectCount} project
                    {saved.projectCount === 1 ? "" : "s"}
                  </span>
                ) : null}
              </KeyOption>
            ))}
            <KeyOption value="new">Paste a new API key</KeyOption>
          </RadioGroup>
        ) : null}
        {choice === "new" ? (
          <div className="space-y-1.5">
            <Input
              type="password"
              className="h-9 max-w-md font-mono"
              autoComplete="off"
              placeholder="Bing Webmaster API key"
              aria-label="Bing Webmaster API key"
              value={apiKey}
              onChange={(event) => {
                setApiKey(event.target.value);
                reset();
              }}
            />
            <p className="text-xs text-muted-foreground">
              In{" "}
              <SafeExternalLink
                url={BING_API_ACCESS_URL}
                label="Bing Webmaster Tools → Settings → API access"
                className="inline-flex items-center gap-1 underline"
              />
              , generate an API key and paste it here.
            </p>
          </div>
        ) : null}
        <Button
          type="button"
          variant="outline"
          size="sm"
          pending={sites.isPending}
          disabled={
            keyRef.kind === "new" && keyRef.apiKey.length < MIN_KEY_LENGTH
          }
          onClick={() => sites.mutate(keyRef)}
        >
          Check key
        </Button>
        <MutationError mutation={sites} />
      </fieldset>

      {checkedRef ? (
        <fieldset className="min-w-0 space-y-2" disabled={!view.canManage}>
          <legend className="text-sm font-medium">2. Site</legend>
          {listed.length === 0 ? (
            <p className="text-sm text-muted-foreground">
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
              <SelectTrigger
                className="h-9 w-full max-w-md"
                aria-label="Bing site"
              >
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
          <Button
            type="button"
            size="sm"
            pending={connect.isPending}
            disabled={!siteUrl || !view.canManage}
            onClick={() => connect.mutate(undefined)}
          >
            Connect Bing
          </Button>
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
    <div className="space-y-5">
      <dl className="grid min-w-0 gap-x-6 gap-y-2 text-sm sm:grid-cols-[auto_1fr]">
        <dt className="text-muted-foreground">Site</dt>
        <dd className="min-w-0 break-all">{connection.siteUrl}</dd>
        <dt className="text-muted-foreground">API key</dt>
        <dd className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
          <KeyRound className="size-3.5 text-muted-foreground" />
          <span className="font-mono">{connection.keyHint}</span>
          {connection.projectCount > 1 ? (
            <span className="text-muted-foreground">
              shared by {connection.projectCount} projects
            </span>
          ) : null}
        </dd>
      </dl>

      {view.canManage ? (
        <div className="flex flex-wrap items-center gap-1">
          <Button
            type="button"
            variant="outline"
            size="sm"
            aria-expanded={replacing}
            onClick={() => setReplacing((value) => !value)}
          >
            Replace key
          </Button>
          <Button
            type="button"
            variant="destructive"
            size="sm"
            disabled={disconnect.isPending}
            onClick={() => setConfirming(true)}
          >
            Disconnect
          </Button>
        </div>
      ) : null}
      {confirming ? (
        <ConfirmDialog
          title="Disconnect Bing?"
          confirmLabel="Disconnect"
          destructive
          pending={disconnect.isPending}
          onClose={() => setConfirming(false)}
          onConfirm={() =>
            disconnect.mutate(undefined, {
              onSettled: () => setConfirming(false),
            })
          }
        >
          The key is deleted when no other project uses it.
        </ConfirmDialog>
      ) : null}
      <MutationError mutation={disconnect} />

      {replacing ? (
        <form
          className="space-y-2 rounded-lg border border-border p-3"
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
          <div className="space-y-1.5">
            <Label htmlFor={newKeyId}>New API key</Label>
            <Input
              id={newKeyId}
              type="password"
              className="h-9 font-mono"
              autoComplete="off"
              value={newKey}
              onChange={(event) => setNewKey(event.target.value)}
            />
          </div>
          <p className="text-xs text-muted-foreground">
            Checked against {connection.siteUrl} first.
            {connection.projectCount > 1
              ? ` All ${connection.projectCount} projects sharing this key switch to the new one.`
              : ""}
          </p>
          <MutationError mutation={replace} />
          <Button
            type="submit"
            size="sm"
            pending={replace.isPending}
            disabled={newKey.trim().length < MIN_KEY_LENGTH}
          >
            Replace
          </Button>
        </form>
      ) : null}

      <BingDataSummary projectId={projectId} />
    </div>
  );
}
