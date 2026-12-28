import { useDeferredValue } from "react"
import { useGetProjectsQuery } from "../../../shared/api/reviewApi.ts"

/** Loads every organization, and looks for projects on the server, because a team can have hundreds. */
export function useFoundProjects(filter: string) {
  const text = useDeferredValue(filter.trim())
  const all = useGetProjectsQuery("")
  const search = useGetProjectsQuery(text, { skip: text === "" })
  const { error, isFetching, refetch } = text && !all.error ? search : all

  return {
    organizations: all.data,
    /** The last answer stays until the next one is here. */
    found: text ? (search.currentData ?? search.data ?? all.data) : all.data,
    error,
    isFetching,
    refetch
  }
}
