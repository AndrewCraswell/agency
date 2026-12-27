import { parseAsString, useQueryState } from "nuqs"

export interface ProjectFilter {
  filter: string
  onFilterChange: (filter: string) => void
}

/** The search lives in the address, so that people can share what they see. */
export function useProjectFilter(): ProjectFilter {
  const [filter, setFilter] = useQueryState("filter", parseAsString.withDefault(""))

  return { filter, onFilterChange: (next) => void setFilter(next || null) }
}
