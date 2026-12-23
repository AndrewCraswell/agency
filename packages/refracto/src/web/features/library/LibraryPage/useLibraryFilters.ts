import { parseAsString, parseAsStringLiteral, useQueryStates } from "nuqs"
import type { ComponentSummary } from "../../../../review/model.ts"

export const LIBRARY_TABS = [
  { value: "all", label: "All", includes: () => true },
  { value: "review", label: "In review", includes: ({ isInReview }: ComponentSummary) => isInReview },
  { value: "issues", label: "With issues", includes: ({ issueCount }: ComponentSummary) => issueCount > 0 },
  { value: "flaky", label: "Flaky", includes: ({ hasFlakyStory }: ComponentSummary) => hasFlakyStory },
  { value: "no-owner", label: "No owner", includes: ({ owner }: ComponentSummary) => !owner }
] as const

export type LibraryTab = (typeof LIBRARY_TABS)[number]["value"]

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
  const tab = LIBRARY_TABS.find(({ value }) => value === show) ?? LIBRARY_TABS[0]
  const text = filter.trim().toLowerCase()

  return {
    show,
    kind,
    filter,
    layout,
    includes: (component: ComponentSummary) =>
      tab.includes(component) &&
      (kind === null || component.kind === kind) &&
      component.name.toLowerCase().includes(text),
    setShow: (value: LibraryTab) => setParams({ show: value }),
    setKind: (value: string | null) => setParams({ kind: value }),
    setFilter: (value: string) => setParams({ filter: value || null }),
    toggleLayout: () => setParams({ layout: layout === "list" ? "pictures" : "list" }),
    clear: () => setParams({ show: null, kind: null, filter: null })
  }
}
