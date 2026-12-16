import { alpha2FromAlpha3 } from "@/shared/countryCodes";

// Country names in English, from ISO codes (Search Console's alpha-3 or
// everyone else's alpha-2), for the country filter and the hub's lists.

let names: Intl.DisplayNames | null = null;

/** "RS" → "Serbia"; unknown codes come back as given, upper case. */
export function alpha2Name(alpha2: string): string {
  try {
    names ??= new Intl.DisplayNames(["en"], { type: "region" });
    return names.of(alpha2.toUpperCase()) ?? alpha2.toUpperCase();
  } catch {
    return alpha2.toUpperCase();
  }
}

/** "usa" → "United States"; unknown codes fall back to "USA". */
export function countryName(alpha3: string): string {
  const alpha2 = alpha2FromAlpha3(alpha3);
  return alpha2 ? alpha2Name(alpha2) : alpha3.toUpperCase();
}
