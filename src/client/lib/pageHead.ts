// Page name first: browsers cut long tab titles from the end, so with several
// tabs open a product-first title would make them all look the same.
export function pageHead(pageName: string) {
  // Fork addition (FORK-CHANGES.md): the app is shown as Seenly.
  return { meta: [{ title: `${pageName} - Seenly` }] };
}
