import type { PeopleSearch } from "../../../review/model.ts"
import { useFindPeopleQuery } from "../api/reviewApi.ts"

/**
 * Finds people and groups by name. While the next names load, those of the earlier ones that still fit stay, so that a
 * list doesn't flicker and never offers someone who doesn't fit anymore.
 */
export function usePeopleSearch(text: string, { skip = false }: { skip?: boolean } = {}) {
  const { currentData, data, isError, isFetching, refetch } = useFindPeopleQuery(text, { skip })

  return {
    found: currentData ?? (data && keepFitting(data, text)),
    /** The names are the ones for this text, and not a part of the earlier ones. */
    isCurrent: currentData !== undefined,
    isError,
    isFetching,
    refetch
  }
}

/** Keeps the people and groups with a word in their name that starts with a text. */
export function keepFitting({ people, groups }: PeopleSearch, text: string): PeopleSearch {
  const start = ` ${text.trim().toLowerCase()}`
  const fits = ({ name }: { name: string }) => ` ${name.toLowerCase()}`.includes(start)
  const left = people.filter(fits)

  return { people: left, groups: groups.filter(fits), count: left.length }
}
