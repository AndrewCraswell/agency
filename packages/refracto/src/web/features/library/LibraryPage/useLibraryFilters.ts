import { parseAsString, parseAsStringLiteral, useQueryStates } from "nuqs"
import { LIBRARY_TABS, type LibraryTab } from "../../../../review/componentPages.ts"

export { LIBRARY_TABS }

const params = {
  show: parseAsStringLiteral(LIBRARY_TABS.map(({ value }) => value)).withDefault("all"),
  kind: parseAsString,
  filter: parseAsString.withDefault(""),
  layout: parseAsStringLiteral(["pictures", "list"]).withDefault("pictures")
}

export type LibraryFilterState = ReturnType<typeof useLibraryFilters>

/** What the library shows. It lives in the address, so people can share what they see. */
export function useLibraryFilters() {
  const [{ show, kind, filter, layout }, setParams] = useQueryStates(params)

  return {
    show,
    kind,
    filter,
    layout,

    setShow: (value: LibraryTab) => setParams({ show: value }),
    setKind: (value: string | null) => setParams({ kind: value }),
    setFilter: (value: string) => setParams({ filter: value || null }),
    toggleLayout: () => setParams({ layout: layout === "list" ? "pictures" : "list" }),
    clear: () => setParams({ show: null, kind: null, filter: null })
  }
}
