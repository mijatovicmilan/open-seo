import { HubSetupError } from "../types";

// Seenly growth hub, Stores (fork feature, see FORK-CHANGES.md): the signed
// JWTs App Store Connect (ES256) and Google's service-account token
// exchange (RS256) ask for. WebCrypto, so it runs in a Worker and in Node.

const ALGORITHMS = {
  ES256: {
    importAs: { name: "ECDSA", namedCurve: "P-256" },
    signWith: { name: "ECDSA", hash: "SHA-256" },
  },
  RS256: {
    importAs: { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    signWith: { name: "RSASSA-PKCS1-v1_5" },
  },
} as const;

function base64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

function jsonPart(value: object): string {
  return base64Url(new TextEncoder().encode(JSON.stringify(value)));
}

/** The DER bytes of a PKCS#8 PEM ("-----BEGIN PRIVATE KEY-----"). Pasted
 *  keys often lose their line breaks or keep "\n" escapes; both are fine. */
function pemToDer(pem: string): Uint8Array<ArrayBuffer> {
  const body = pem
    .replace(/\\n/g, "\n")
    .replace(/-----(BEGIN|END) [A-Z ]*PRIVATE KEY-----/g, "")
    .replace(/\s+/g, "");
  try {
    const binary = atob(body);
    const der = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) der[i] = binary.charCodeAt(i);
    return der;
  } catch {
    throw new HubSetupError("The private key is not a valid PEM key.");
  }
}

export async function signJwt(
  alg: keyof typeof ALGORITHMS,
  privateKeyPem: string,
  header: Record<string, string>,
  claims: Record<string, string | number>,
): Promise<string> {
  const spec = ALGORITHMS[alg];
  let key: CryptoKey;
  try {
    key = await crypto.subtle.importKey(
      "pkcs8",
      pemToDer(privateKeyPem),
      spec.importAs,
      false,
      ["sign"],
    );
  } catch (error) {
    if (error instanceof HubSetupError) throw error;
    throw new HubSetupError(
      `The private key could not be read as a ${alg === "ES256" ? "P-256 (.p8)" : "RSA"} key.`,
    );
  }
  const unsigned = `${jsonPart({ alg, typ: "JWT", ...header })}.${jsonPart(claims)}`;
  // ECDSA in WebCrypto signs in the raw r||s form JWTs use.
  const signature = await crypto.subtle.sign(
    spec.signWith,
    key,
    new TextEncoder().encode(unsigned),
  );
  return `${unsigned}.${base64Url(new Uint8Array(signature))}`;
}
