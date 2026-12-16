import { z } from "zod";
import { HUB_CONNECTOR_IDS } from "@/shared/hubConnectors";

// Seenly growth hub (fork feature, see FORK-CHANGES.md): the Sources
// section's requests.

export const hubProjectSchema = z.object({ projectId: z.string().min(1) });

const connectorSchema = z.enum(HUB_CONNECTOR_IDS);

const fieldValues = z.record(z.string().max(64), z.string().max(20_000));

export const hubConnectorSchema = z.object({
  projectId: z.string().min(1),
  connector: connectorSchema,
});

export const connectHubSchema = z.object({
  projectId: z.string().min(1),
  connector: connectorSchema,
  key: z.discriminatedUnion("kind", [
    z.object({ kind: z.literal("new"), values: fieldValues }),
    z.object({ kind: z.literal("existing"), id: z.string().min(1) }),
    z.object({ kind: z.literal("env") }),
    z.object({ kind: z.literal("none") }),
  ]),
  config: fieldValues,
});
