import type { z } from "zod";
import type {
  HubConnectorId,
  HubCredentialProvider,
  HubRunTrigger,
} from "@/shared/hubConnectors";

// Seenly growth hub (fork feature, see FORK-CHANGES.md): what a connector
// is. Each connector lives in its own file under ./connectors/ and is
// listed once in ./connectors/index.ts; the runner, the Sources section
// and the screens' Connect states read everything they need from here.

/** How often the runner starts a connector. The internal cron ticks every
 *  5 minutes; a slot runs once per project however often it fires. */
export type HubCadence =
  /** Every tick (work spread through the day, e.g. URL Inspection). */
  | { every: "tick" }
  | { every: "hour" }
  /** Once a UTC day, from `afterHourUtc` (default 0) on. */
  | { every: "day"; afterHourUtc?: number }
  /** Never scheduled: only "Refresh now" or the connector's own upload. */
  | { every: "manual" };

/** A text field in the Connect form. Values arrive as strings. */
export type HubField = {
  name: string;
  label: string;
  placeholder?: string;
  help?: string;
  multiline?: boolean;
  optional?: boolean;
  /** When the field is left empty, the server's .env value of this name is
   *  used (and offered as "Use the key from the server's .env"). */
  env?: string;
};

export type HubCredentialSpec = {
  provider: HubCredentialProvider;
  /** "Cloudflare API token". */
  label: string;
  /** Where to create it and which scopes it needs. */
  help: string;
  /** One field: the secret is that value. Several: the secret is a JSON
   *  object of field name to value. The first field gives the hint. */
  fields: readonly HubField[];
};

export type HubConfigSpec<Config> = {
  fields: readonly HubField[];
  /** Parses the form's strings (after .env defaults are filled in). */
  schema: z.ZodType<Config>;
};

/** Something the connector still needs before it can run. */
export type HubNeed = {
  /** Stable code: "credential", "config", "domain", "gsc", "bing",
   *  "posthog", or a connector's own. */
  code: string;
  message: string;
  /** Where to fix it: an anchor on the Integrations page ("#bing-webmaster")
   *  or an app path ("/p/$projectId/settings"; the UI fills in the id). */
  href?: string;
};

export type HubProject = {
  id: string;
  organizationId: string;
  name: string;
  domain: string | null;
};

export type HubNeedsContext<Config> = {
  project: HubProject;
  /** Parsed config, or null when it is missing or invalid (the framework
   *  reports that need itself). */
  config: Config | null;
};

export type HubRunContext<Config> = {
  project: HubProject;
  config: Config;
  /** The decrypted secret (or the .env one); null when the connector has
   *  no credential spec. */
  secret: string | null;
  /** The connector's own bookkeeping from the last run (parsed JSON). */
  state: unknown;
  saveState: (next: unknown) => Promise<void>;
  now: Date;
  trigger: HubRunTrigger;
  /** HUB_DRY_OUTBOUND=1: log outbound writes instead of sending them. */
  dryOutbound: boolean;
};

export type HubRunResult = {
  rowsWritten?: number;
  /** Newest day (YYYY-MM-DD) the source had data for. */
  dataThrough?: string | null;
  /** One line for the Sources list ("128 pages, 3 new"). */
  message?: string;
};

/** Thrown from `check` or `run` with a message the owner can act on. */
export class HubSetupError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "HubSetupError";
  }
}

/** Runs `work`, turning a HubSetupError into data: the app's error path
 *  strips thrown messages, and these are ones the owner can act on. */
export async function asSetupResult<T>(
  work: () => Promise<T>,
): Promise<{ ok: true; value: T } | { ok: false; message: string }> {
  try {
    return { ok: true, value: await work() };
  } catch (error) {
    if (error instanceof HubSetupError) {
      return { ok: false, message: error.message };
    }
    throw error;
  }
}

export type HubConnector<Config = unknown> = {
  id: HubConnectorId;
  label: string;
  /** Why connect it: shown on the Connect state of its screen. */
  description: string;
  cadence: HubCadence;
  /** False while the connector is a stub: listed as "Coming soon",
   *  cannot be connected, never run. */
  available: boolean;
  /** Runs for every project without a hub_connectors row (the owner can
   *  still switch it off). */
  defaultOn?: boolean;
  credential?: HubCredentialSpec;
  config?: HubConfigSpec<Config>;
  /** What else is missing (a Search Console connection, a domain). The
   *  framework adds credential and config needs itself. */
  needs?: (ctx: HubNeedsContext<Config>) => Promise<HubNeed[]>;
  /** True when the key or settings point at the provider's sandbox: its
   *  numbers are test data, and every screen showing them says so. */
  testData?: (ctx: { config: Config; secret: string }) => boolean;
  /** Optional live check on Connect (a cheap read); throw HubSetupError. */
  check?: (ctx: HubRunContext<Config>) => Promise<void>;
  run: (ctx: HubRunContext<Config>) => Promise<HubRunResult>;
};

/** Keeps each connector file's Config type while the registry holds them
 *  as one list. */
export function defineConnector<Config>(
  connector: HubConnector<Config>,
): HubConnector {
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the runner only hands a connector its own parsed config
  return connector as unknown as HubConnector;
}
