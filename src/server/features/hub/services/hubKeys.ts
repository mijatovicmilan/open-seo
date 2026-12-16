import { z } from "zod";
import { getOptionalEnvValue } from "@/server/lib/runtime-env";
import { HubSetupError, type HubConnector, type HubField } from "../types";

// Seenly growth hub (fork feature, see FORK-CHANGES.md): how a connector's
// key and settings are put together from the Connect form and the server's
// .env. A one-field key is that value; a key of several fields is a JSON
// object of field name to value (read it with secretFields).

export const hintOf = (value: string) => value.trim().slice(-4);

/** A multi-field secret's parts ({ keyId, issuerId, privateKey }). */
export function secretFields(secret: string): Record<string, string> {
  const parsed = z.record(z.string(), z.string()).safeParse(JSON.parse(secret));
  if (!parsed.success)
    throw new HubSetupError("The stored key is not in the expected format.");
  return parsed.data;
}

/** Values the server's .env gives for fields left empty. */
export async function withEnvDefaults(
  fields: readonly HubField[],
  values: Record<string, string>,
): Promise<Record<string, string>> {
  const out = { ...values };
  for (const field of fields) {
    if (out[field.name]?.trim() || !field.env) continue;
    const value = (await getOptionalEnvValue(field.env))?.trim();
    if (value) out[field.name] = value;
  }
  return out;
}

export function secretFromValues(
  fields: readonly HubField[],
  values: Record<string, string>,
): string | null {
  for (const field of fields) {
    if (!field.optional && !values[field.name]?.trim()) return null;
  }
  const [first] = fields;
  if (fields.length === 1 && first) return values[first.name]?.trim() ?? null;
  return JSON.stringify(
    Object.fromEntries(
      fields
        .filter((field) => values[field.name]?.trim())
        .map((field) => [field.name, values[field.name]?.trim() ?? ""]),
    ),
  );
}

/** The key built from .env alone, when every required field has one. */
export async function envSecret(def: HubConnector): Promise<string | null> {
  if (!def.credential) return null;
  const fields = def.credential.fields;
  if (!fields.some((field) => field.env)) return null;
  return secretFromValues(fields, await withEnvDefaults(fields, {}));
}

export function parseJsonObject(text: string | null): Record<string, string> {
  if (!text) return {};
  const parsed = z.record(z.string(), z.string()).safeParse(JSON.parse(text));
  return parsed.success ? parsed.data : {};
}
