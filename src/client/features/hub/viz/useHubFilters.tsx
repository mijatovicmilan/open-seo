// Seenly growth hub, charts (fork feature, see FORK-CHANGES.md): click a
// row to filter the whole screen by it, as Plausible does. The filters
// live in the URL's `f` param, "country:RS,channel:ai" (one value per
// field; values are URI-encoded), so a filtered view can be shared and
// the back button undoes a click. Screens opt in: the route adds
// `f: hubFilterParam` to its search schema and hands `f` and a setter to
// the hook.
import { XIcon } from "@phosphor-icons/react";
import { z } from "zod";

/** The route's search schema entry: `f: hubFilterParam`. */
export const hubFilterParam = z.string().optional().catch(undefined);

export type HubFilter<F extends string> = { field: F; value: string };

function parse<F extends string>(
  raw: string | undefined,
  fields: readonly F[],
): HubFilter<F>[] {
  const out: HubFilter<F>[] = [];
  for (const part of (raw ?? "").split(",")) {
    const at = part.indexOf(":");
    const field = fields.find((name) => name === part.slice(0, at));
    if (at < 1 || !field || out.some((f) => f.field === field)) continue;
    try {
      const value = decodeURIComponent(part.slice(at + 1));
      if (value !== "") out.push({ field, value });
    } catch {
      // A hand-edited URL with a broken escape: drop that filter.
    }
  }
  return out;
}

function serialize<F extends string>(filters: HubFilter<F>[]) {
  const text = filters
    .map((f) => `${f.field}:${encodeURIComponent(f.value)}`)
    .join(",");
  return text || undefined;
}

/**
 * - `f`: the route's `f` search value.
 * - `setF`: writes it back (navigate with `replace: false`, so Back
 *   undoes a filter); undefined removes the param.
 * - `fields`: the fields this screen filters by; others are ignored.
 *
 * Returns the filters, `get(field)`, `set(field, value)`,
 * `toggle(field, value)` (a second click on the same value removes it),
 * `remove(field)` and `clear()`.
 */
export function useHubFilters<F extends string>(
  f: string | undefined,
  setF: (next: string | undefined) => void,
  fields: readonly F[],
) {
  const filters = parse(f, fields);
  const write = (next: HubFilter<F>[]) => setF(serialize(next));
  return {
    filters,
    get: (field: F) => filters.find((x) => x.field === field)?.value ?? null,
    set: (field: F, value: string) =>
      write([...filters.filter((x) => x.field !== field), { field, value }]),
    toggle: (field: F, value: string) => {
      const same = filters.some((x) => x.field === field && x.value === value);
      const rest = filters.filter((x) => x.field !== field);
      write(same ? rest : [...rest, { field, value }]);
    },
    remove: (field: F) => write(filters.filter((x) => x.field !== field)),
    clear: () => setF(undefined),
  };
}

/**
 * The applied filters as chips, "Country is Serbia ×", with Clear all
 * when there are two or more. Nothing when there are none.
 *
 * - `names`: each field's name ("Country").
 * - `format`: how a value reads ("RS" → "Serbia"); the raw value by default.
 */
export function FilterChips<F extends string>({
  filters,
  names,
  format,
  onRemove,
  onClear,
}: {
  filters: HubFilter<F>[];
  names: Record<F, string>;
  format?: (field: F, value: string) => string;
  onRemove: (field: F) => void;
  onClear: () => void;
}) {
  if (filters.length === 0) return null;
  return (
    <div className="o-viz-chips" aria-label="Filters" role="group">
      {filters.map((filter) => {
        const name = names[filter.field];
        const value = format
          ? format(filter.field, filter.value)
          : filter.value;
        return (
          <span key={filter.field} className="o-chip">
            <span className="o-k">{name}</span>
            <span className="max-w-56 truncate">{value}</span>
            <button
              type="button"
              className="o-x"
              aria-label={`Remove ${name.toLowerCase()} filter`}
              onClick={() => onRemove(filter.field)}
            >
              <XIcon aria-hidden />
            </button>
          </span>
        );
      })}
      {filters.length > 1 ? (
        <button
          type="button"
          className="o-btn o-btn-quiet o-sm"
          onClick={onClear}
        >
          Clear all
        </button>
      ) : null}
    </div>
  );
}
