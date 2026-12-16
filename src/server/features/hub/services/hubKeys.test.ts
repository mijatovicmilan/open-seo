import { afterEach, describe, expect, it, vi } from "vitest";
import { appStoreConnector } from "../connectors/appStore";
import { googlePlayConnector } from "../connectors/googlePlay";
import { appStoreKey, appStoreToken } from "../stores/appStoreClient";
import { serviceAccount } from "../stores/googlePlayClient";
import { signJwt } from "../stores/signJwt";
import { envSecret } from "./hubKeys";

// The connectors' runs write through it; only their key fields are read.
vi.mock("../stores/StoresRepository", () => ({ StoresRepository: {} }));
vi.mock("../breakdowns/BreakdownsRepository", () => ({
  BreakdownsRepository: {},
}));

// The store keys as the owner's .env holds them: one line each, in single
// quotes, which dotenv and Docker Compose take literally, so the .p8 key's
// line breaks arrive as "\n" and the JSON key as written. Synthetic keys.

const NOW = new Date("2026-12-15T10:00:00Z");

async function pemOneLine(algorithm: EcKeyGenParams | RsaHashedKeyGenParams) {
  const pair = await crypto.subtle.generateKey(algorithm, true, ["sign"]);
  if (!("privateKey" in pair)) throw new Error("expected a key pair");
  const der = await crypto.subtle.exportKey("pkcs8", pair.privateKey);
  const body = btoa(String.fromCharCode(...new Uint8Array(der)));
  const lines = body.match(/.{1,64}/g) ?? [];
  return ["-----BEGIN PRIVATE KEY-----", ...lines, "-----END PRIVATE KEY-----"]
    .join("\\n")
    .concat("\\n");
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("store keys from .env", () => {
  it("signs App Store Connect tokens with a one-line .p8 key", async () => {
    vi.stubEnv("APP_STORE_CONNECT_KEY_ID", "KEY123");
    vi.stubEnv("APP_STORE_CONNECT_ISSUER_ID", "issuer-1");
    vi.stubEnv(
      "APP_STORE_CONNECT_PRIVATE_KEY",
      await pemOneLine({ name: "ECDSA", namedCurve: "P-256" }),
    );

    const secret = await envSecret(appStoreConnector);
    const token = await appStoreToken(appStoreKey(secret), NOW);
    const header = Buffer.from(token.split(".")[0] ?? "", "base64url");
    expect(JSON.parse(header.toString())).toMatchObject({
      alg: "ES256",
      kid: "KEY123",
    });
  });

  it("reads a minified service account JSON key", async () => {
    const privateKey = (
      await pemOneLine({
        name: "RSASSA-PKCS1-v1_5",
        modulusLength: 2048,
        publicExponent: new Uint8Array([1, 0, 1]),
        hash: "SHA-256",
      })
    ).replaceAll("\\n", "\n");
    vi.stubEnv(
      "GOOGLE_PLAY_SERVICE_ACCOUNT_JSON",
      JSON.stringify({
        type: "service_account",
        client_email: "reports@example.iam.gserviceaccount.com",
        private_key: privateKey,
      }),
    );

    const account = serviceAccount(await envSecret(googlePlayConnector));
    expect(account.client_email).toBe(
      "reports@example.iam.gserviceaccount.com",
    );
    await expect(
      signJwt("RS256", account.private_key, {}, { iss: account.client_email }),
    ).resolves.toMatch(/^[\w-]+\.[\w-]+\.[\w-]+$/);
  });
});
