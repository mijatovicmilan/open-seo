// Seenly growth hub (fork feature, see FORK-CHANGES.md): copy helpers the
// hub's server rules and screens share.

/** "A", "A and B", "A, B and C". */
export const listNames = (names: readonly string[]) =>
  names.length <= 2
    ? names.join(" and ")
    : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
