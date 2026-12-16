import * as React from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Btn, GlassDialog } from "@/client/components/optic";
import { Input } from "@/client/components/ui/input";
import { Textarea } from "@/client/components/ui/textarea";
import { Note } from "@/client/features/settings/optic/layout";
import { KeyChoices } from "@/client/features/posthog/posthogUi";
import { getStandardErrorMessage } from "@/client/lib/error-messages";
import { connectHubConnector } from "@/serverFunctions/hub";
import { hubSourcesQueryKey, type HubSource } from "./hubQueries";

// Seenly growth hub (fork feature, see FORK-CHANGES.md): the one Connect
// form every connector uses. It asks for what the connector declares: a key
// (an organization's saved one, the server's .env one, or a new one) and
// its settings.

type Field = NonNullable<HubSource["config"]>["fields"][number];

function FieldInput({
  field,
  value,
  onChange,
  secret,
}: {
  field: Field;
  value: string;
  onChange: (value: string) => void;
  secret?: boolean;
}) {
  const id = React.useId();
  const hint =
    field.help ??
    (field.hasEnv && !secret
      ? "Left empty, the server's .env value is used."
      : null);
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="text-[13px] leading-5 font-semibold">
        {field.label}
        {field.optional ? (
          <span className="font-normal text-(--o-ink-3)"> (optional)</span>
        ) : null}
      </label>
      {field.multiline ? (
        <Textarea
          id={id}
          className="font-mono text-xs"
          rows={4}
          autoComplete="off"
          spellCheck={false}
          placeholder={field.placeholder ?? undefined}
          value={value}
          onChange={(event) => onChange(event.target.value)}
        />
      ) : (
        <Input
          id={id}
          type={secret ? "password" : "text"}
          className={secret ? "font-mono" : undefined}
          autoComplete="off"
          placeholder={field.placeholder ?? undefined}
          value={value}
          onChange={(event) => onChange(event.target.value)}
        />
      )}
      {hint ? (
        <p className="mt-2.5 text-xs leading-4 text-(--o-ink-3)">{hint}</p>
      ) : null}
    </div>
  );
}

export function HubConnectDialog({
  projectId,
  source,
  onClose,
}: {
  projectId: string;
  source: HubSource;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const credential = source.credential;
  const [choice, setChoice] = React.useState(() => {
    if (!credential) return "none";
    const saved = credential.savedKeys[0];
    if (saved) return `existing:${saved.id}`;
    return credential.envAvailable ? "env" : "new";
  });
  const [keyValues, setKeyValues] = React.useState<Record<string, string>>({});
  const [config, setConfig] = React.useState<Record<string, string>>(
    source.config?.values ?? {},
  );

  const connect = useMutation({
    mutationFn: () =>
      connectHubConnector({
        data: {
          projectId,
          connector: source.id,
          key:
            choice === "none"
              ? { kind: "none" }
              : choice === "env"
                ? { kind: "env" }
                : choice === "new"
                  ? { kind: "new", values: keyValues }
                  : { kind: "existing", id: choice.slice("existing:".length) },
          config,
        },
      }),
    onSuccess: (result) => {
      if (!result.ok) return;
      void queryClient.invalidateQueries({
        queryKey: hubSourcesQueryKey(projectId),
      });
      toast.success(`${source.label} is connected.`);
      onClose();
    },
  });
  const error =
    connect.data && !connect.data.ok
      ? connect.data.message
      : connect.isError
        ? getStandardErrorMessage(connect.error)
        : null;

  return (
    <GlassDialog
      title={`Connect ${source.label}`}
      description={source.description}
      onClose={onClose}
      busy={connect.isPending}
    >
      <form
        className="o-dialog-main flex flex-col gap-5"
        onSubmit={(event) => {
          event.preventDefault();
          connect.mutate();
        }}
      >
        {credential ? (
          <fieldset className="min-w-0 space-y-3">
            <legend className="mb-2 text-[13px] leading-5 font-semibold">
              {credential.label}
            </legend>
            {credential.savedKeys.length > 0 || credential.envAvailable ? (
              <KeyChoices
                label={credential.label}
                value={choice}
                onChange={setChoice}
                options={[
                  ...credential.savedKeys.map((saved) => ({
                    value: `existing:${saved.id}`,
                    label: (
                      <>
                        Use saved key{" "}
                        <span className="font-mono">…{saved.hint}</span>
                      </>
                    ),
                    hint:
                      saved.projectCount > 0
                        ? `Used by ${saved.projectCount} project${saved.projectCount === 1 ? "" : "s"}`
                        : undefined,
                  })),
                  ...(credential.envAvailable
                    ? [
                        {
                          value: "env",
                          label: "Use the key from the server's .env",
                        },
                      ]
                    : []),
                  { value: "new", label: "Paste a new key" },
                ]}
              />
            ) : null}
            {choice === "new" ? (
              <div className="flex flex-col gap-4">
                {credential.fields.map((field) => (
                  <FieldInput
                    key={field.name}
                    field={field}
                    secret
                    value={keyValues[field.name] ?? ""}
                    onChange={(value) =>
                      setKeyValues((current) => ({
                        ...current,
                        [field.name]: value,
                      }))
                    }
                  />
                ))}
                <p className="text-xs leading-4 text-(--o-ink-3)">
                  {credential.help} It is stored encrypted, shown only by its
                  last four characters, and other projects can reuse it.
                </p>
              </div>
            ) : null}
          </fieldset>
        ) : null}
        {source.config && source.config.fields.length > 0 ? (
          <fieldset className="min-w-0 space-y-4">
            <legend className="mb-2 text-[13px] leading-5 font-semibold">
              Settings
            </legend>
            {source.config.fields.map((field) => (
              <FieldInput
                key={field.name}
                field={field}
                value={config[field.name] ?? ""}
                onChange={(value) =>
                  setConfig((current) => ({ ...current, [field.name]: value }))
                }
              />
            ))}
          </fieldset>
        ) : null}
        {source.needs
          .filter(
            (need) => need.code !== "credential" && need.code !== "config",
          )
          .map((need) => (
            <Note key={need.code} tone="warn">
              {need.message}
            </Note>
          ))}
        {error ? <Note tone="bad">{error}</Note> : null}
        <div className="o-dialog-actions">
          <Btn variant="quiet" onClick={onClose} disabled={connect.isPending}>
            Cancel
          </Btn>
          <Btn variant="primary" type="submit" pending={connect.isPending}>
            Connect
          </Btn>
        </div>
      </form>
    </GlassDialog>
  );
}
