import { getOptionalEnvValue } from "@/server/lib/runtime-env";
import {
  decryptSecret,
  encryptSecret,
  SecretKeyMissingError,
} from "@/server/lib/secretBox";
import {
  HUB_CONNECTOR_AREA,
  type HubConnectorId,
} from "@/shared/hubConnectors";
import { HUB_CONNECTORS, hubConnector } from "../connectors";
import {
  HubRepository,
  type HubConnectorRow,
} from "../repositories/HubRepository";
import {
  HubSetupError,
  type HubCadence,
  type HubConnector,
  type HubField,
  type HubNeed,
  type HubProject,
} from "../types";
import {
  envSecret,
  hintOf,
  parseJsonObject,
  secretFromValues,
  withEnvDefaults,
} from "./hubKeys";

// Seenly growth hub (fork feature, see FORK-CHANGES.md): a connector's
// state for a project, what it still needs, and connecting it. Keys are
// stored once per organization, encrypted with BETTER_AUTH_SECRET, and
// shown only by their last four characters; a key left out falls back to
// the server's .env value its fields name.

export type HubKeyRef =
  | { kind: "new"; values: Record<string, string> }
  | { kind: "existing"; id: string }
  | { kind: "env" }
  | { kind: "none" };

export type PreparedConnector = {
  def: HubConnector;
  project: HubProject;
  row: HubConnectorRow | null;
  active: boolean;
  config: unknown;
  secret: string | null;
  keySource:
    | { kind: "stored"; id: string; hint: string }
    | { kind: "env"; hint: string }
    | null;
  needs: HubNeed[];
};

function isActive(def: HubConnector, row: HubConnectorRow | null): boolean {
  if (!def.available) return false;
  return row ? row.enabled : Boolean(def.defaultOn);
}

async function resolveConfig(
  def: HubConnector,
  row: HubConnectorRow | null,
): Promise<{ config: unknown; ok: boolean; message?: string }> {
  if (!def.config) return { config: null, ok: true };
  const values = await withEnvDefaults(
    def.config.fields,
    parseJsonObject(row?.config ?? null),
  );
  const parsed = def.config.schema.safeParse(values);
  if (parsed.success) return { config: parsed.data, ok: true };
  return {
    config: null,
    ok: false,
    message: parsed.error.issues[0]?.message ?? "Settings are incomplete.",
  };
}

async function resolveSecret(
  def: HubConnector,
  project: HubProject,
  row: HubConnectorRow | null,
): Promise<{
  secret: string | null;
  keySource: PreparedConnector["keySource"];
  problem?: string;
}> {
  if (!def.credential) return { secret: null, keySource: null };
  if (row?.credentialId) {
    const stored = await HubRepository.getCredential(
      project.organizationId,
      row.credentialId,
    );
    if (stored) {
      try {
        return {
          secret: await decryptSecret(stored.encryptedSecret),
          keySource: { kind: "stored", id: stored.id, hint: stored.hint },
        };
      } catch {
        return {
          secret: null,
          keySource: null,
          problem:
            "The stored key can no longer be decrypted (the server secret changed). Connect it again.",
        };
      }
    }
  }
  const fromEnv = await envSecret(def);
  if (fromEnv) {
    const first = def.credential.fields[0];
    const firstValue = first?.env
      ? await getOptionalEnvValue(first.env)
      : undefined;
    return {
      secret: fromEnv,
      keySource: { kind: "env", hint: hintOf(firstValue ?? fromEnv) },
    };
  }
  return { secret: null, keySource: null };
}

async function prepare(
  def: HubConnector,
  project: HubProject,
  row: HubConnectorRow | null,
): Promise<PreparedConnector> {
  const [config, key] = await Promise.all([
    resolveConfig(def, row),
    resolveSecret(def, project, row),
  ]);
  const needs: HubNeed[] = [];
  if (def.credential && !key.secret) {
    needs.push({
      code: "credential",
      message: key.problem ?? `Add a ${def.credential.label}.`,
    });
  }
  if (!config.ok) {
    needs.push({
      code: "config",
      message: config.message ?? "Settings are incomplete.",
    });
  }
  if (def.needs) {
    needs.push(
      ...(await def.needs({
        project,
        config: config.ok ? config.config : null,
      })),
    );
  }
  return {
    def,
    project,
    row,
    active: isActive(def, row),
    config: config.config,
    secret: key.secret,
    keySource: key.keySource,
    needs,
  };
}

function cadenceLabel(cadence: HubCadence): string {
  switch (cadence.every) {
    case "tick":
      return "Through the day";
    case "hour":
      return "Hourly";
    case "day":
      return "Daily";
    case "manual":
      return "On upload";
  }
}

const publicField = (field: HubField) => ({
  name: field.name,
  label: field.label,
  placeholder: field.placeholder ?? null,
  help: field.help ?? null,
  multiline: Boolean(field.multiline),
  optional: Boolean(field.optional),
  hasEnv: Boolean(field.env),
});

/** Every connector for the Sources section and the screens' Connect
 *  states: status, freshness, needs and what its Connect form asks. */
async function getSources(projectId: string, organizationId: string) {
  const project = await HubRepository.getProject(projectId);
  if (!project || project.organizationId !== organizationId) return [];
  const rows = await HubRepository.listProjectConnectorRows(projectId);
  return Promise.all(
    HUB_CONNECTORS.map(async (def) => {
      const row = rows.find((entry) => entry.connector === def.id) ?? null;
      const [prepared, lastRun, lastOk, savedKeys, envKey] = await Promise.all([
        prepare(def, project, row),
        HubRepository.latestRun(projectId, def.id),
        HubRepository.latestRun(projectId, def.id, "ok"),
        def.credential
          ? HubRepository.listCredentials(
              organizationId,
              def.credential.provider,
            )
          : Promise.resolve([]),
        envSecret(def),
      ]);
      const storedConfig = parseJsonObject(row?.config ?? null);
      return {
        id: def.id,
        area: HUB_CONNECTOR_AREA[def.id],
        label: def.label,
        description: def.description,
        cadence: cadenceLabel(def.cadence),
        available: def.available,
        enabled: prepared.active,
        connected: prepared.active && prepared.needs.length === 0,
        needs: prepared.needs,
        key: prepared.keySource
          ? prepared.keySource.kind === "stored"
            ? { kind: "stored" as const, hint: prepared.keySource.hint }
            : { kind: "env" as const, hint: prepared.keySource.hint }
          : null,
        credential: def.credential
          ? {
              label: def.credential.label,
              help: def.credential.help,
              fields: def.credential.fields.map(publicField),
              savedKeys: savedKeys.map((saved) => ({
                id: saved.id,
                hint: saved.hint,
                projectCount: saved.projectCount,
              })),
              envAvailable: Boolean(envKey),
            }
          : null,
        config: def.config
          ? {
              fields: def.config.fields.map(publicField),
              values: Object.fromEntries(
                def.config.fields.map((field) => [
                  field.name,
                  storedConfig[field.name] ?? "",
                ]),
              ),
            }
          : null,
        lastRun: lastRun
          ? {
              status: lastRun.status,
              trigger: lastRun.trigger,
              startedAt: lastRun.startedAt,
              finishedAt: lastRun.finishedAt,
              message: lastRun.message,
            }
          : null,
        lastSuccessAt: lastOk?.finishedAt ?? null,
        dataThrough: lastOk?.dataThrough ?? null,
        // Read from the key and settings it runs with now.
        testData: Boolean(
          def.testData &&
          prepared.secret &&
          prepared.config &&
          def.testData({ config: prepared.config, secret: prepared.secret }),
        ),
      };
    }),
  );
}

function explainSetup(error: unknown): never {
  if (error instanceof SecretKeyMissingError) {
    throw new HubSetupError(
      "The server needs BETTER_AUTH_SECRET in .env to store API keys encrypted.",
    );
  }
  throw error;
}

/** Connect (or reconnect with new settings). Checks the key and settings
 *  live when the connector can, before anything is stored. */
async function connect(input: {
  organizationId: string;
  projectId: string;
  connector: HubConnectorId;
  key: HubKeyRef;
  config: Record<string, string>;
}): Promise<void> {
  const def = hubConnector(input.connector);
  if (!def.available) throw new HubSetupError(`${def.label} is not built yet.`);
  const project = await HubRepository.getProject(input.projectId);
  if (!project || project.organizationId !== input.organizationId) {
    throw new HubSetupError("Project not found.");
  }

  let secret: string | null = null;
  let credentialId: string | null = null;
  if (def.credential) {
    const fields = def.credential.fields;
    if (input.key.kind === "new") {
      secret = secretFromValues(fields, input.key.values);
      if (!secret)
        throw new HubSetupError(`Fill in the ${def.credential.label}.`);
    } else if (input.key.kind === "existing") {
      const stored = await HubRepository.getCredential(
        input.organizationId,
        input.key.id,
      );
      if (!stored || stored.provider !== def.credential.provider) {
        throw new HubSetupError("That key is no longer stored.");
      }
      credentialId = stored.id;
      try {
        secret = await decryptSecret(stored.encryptedSecret);
      } catch {
        throw new HubSetupError(
          "The stored key can no longer be decrypted. Paste it again.",
        );
      }
    } else if (input.key.kind === "env") {
      secret = await envSecret(def);
      if (!secret)
        throw new HubSetupError("The server's .env has no such key.");
    } else {
      throw new HubSetupError(`${def.label} needs a ${def.credential.label}.`);
    }
  }

  const configFields = def.config?.fields ?? [];
  const configValues = Object.fromEntries(
    configFields
      .map(
        (field) =>
          [field.name, input.config[field.name]?.trim() ?? ""] as const,
      )
      .filter(([, value]) => value),
  );
  let config: unknown = null;
  if (def.config) {
    const parsed = def.config.schema.safeParse(
      await withEnvDefaults(configFields, configValues),
    );
    if (!parsed.success) {
      throw new HubSetupError(
        parsed.error.issues[0]?.message ?? "Check the settings.",
      );
    }
    config = parsed.data;
  }

  if (def.check) {
    await def.check({
      project,
      config,
      secret,
      state: null,
      saveState: async () => {},
      now: new Date(),
      trigger: "manual",
      dryOutbound: true,
    });
  }

  if (def.credential && input.key.kind === "new" && secret) {
    const first = def.credential.fields[0];
    const firstValue =
      first && input.key.kind === "new" ? input.key.values[first.name] : "";
    try {
      credentialId = await HubRepository.insertCredential({
        organizationId: input.organizationId,
        provider: def.credential.provider,
        encryptedSecret: await encryptSecret(secret),
        hint: hintOf(firstValue ?? secret),
      });
    } catch (error) {
      explainSetup(error);
    }
  }

  await HubRepository.upsertConnector({
    projectId: input.projectId,
    connector: input.connector,
    enabled: true,
    credentialId,
    config:
      Object.keys(configValues).length > 0
        ? JSON.stringify(configValues)
        : null,
  });
}

/** Switches the connector off for the project. Its data, settings and the
 *  organization's key stay. */
async function disconnect(
  projectId: string,
  connector: HubConnectorId,
): Promise<void> {
  hubConnector(connector);
  await HubRepository.upsertConnector({ projectId, connector, enabled: false });
}

export const HubConnectorService = {
  prepare,
  getSources,
  connect,
  disconnect,
} as const;
