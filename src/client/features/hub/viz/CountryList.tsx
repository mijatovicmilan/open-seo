// Seenly growth hub, charts (fork feature, see FORK-CHANGES.md): countries
// as a rank list with round flags and English names, from ISO-2 codes
// ("RS"). "" is a visit whose country is unknown.
import { GlobeHemisphereWestIcon } from "@phosphor-icons/react";
import { alpha2Name } from "@/client/features/gsc-history/countryNames";
import { RankList, type RankListProps } from "./RankList";

// One small file per flag, fetched only when shown (as CountryFlag.tsx).
const FLAG_URLS = import.meta.glob<string>(
  "/node_modules/country-flag-icons/1x1/*.svg",
  { eager: true, exhaustive: true, import: "default", query: "?url&no-inline" },
);

/** A round 16px flag for an ISO-2 code; a globe when unknown.
 *  Decorative: put the name beside it. */
export function CountryFlag({ code }: { code: string }) {
  const url = code
    ? FLAG_URLS[
        `/node_modules/country-flag-icons/1x1/${code.toUpperCase()}.svg`
      ]
    : undefined;
  if (!url) return <GlobeHemisphereWestIcon aria-hidden />;
  return (
    <img
      src={url}
      alt=""
      width={16}
      height={16}
      loading="lazy"
      className="o-viz-flag"
    />
  );
}

/** "Serbia" for "RS", "Unknown" for "". */
export function countryLabel(code: string): string {
  return code ? alpha2Name(code) : "Unknown";
}

/**
 * - `rows`: `code` (ISO-2, "" for unknown), `value`, optional `sub`.
 * - Everything else as RankList (`onSelect` gets the code).
 */
export function CountryList({
  rows,
  labelHead = "Country",
  title = "All countries",
  ...rest
}: Omit<RankListProps, "rows"> & {
  rows: Array<{
    code: string;
    value: number;
    sub?: RankListProps["rows"][number]["sub"];
  }>;
}) {
  return (
    <RankList
      {...rest}
      labelHead={labelHead}
      title={title}
      rows={rows.map((row) => ({
        key: row.code,
        label: countryLabel(row.code),
        icon: <CountryFlag code={row.code} />,
        value: row.value,
        sub: row.sub,
      }))}
    />
  );
}
