import { useGetCompanyPeopleQuery } from "../../shared/api/reviewApi.ts"
import { usePeopleSearch } from "../../shared/hooks/usePeopleSearch.ts"

/** Finds people by name who can be in a team. Guests can't, nor can people who are still invited or not in the company. */
export function useColleagueSearch(text: string) {
  const { found, isError, isFetching, refetch } = usePeopleSearch(text)
  const { data: company, isLoading } = useGetCompanyPeopleQuery()

  const colleagues = new Set(
    company?.people.flatMap(({ id, guestOf, expiresAt }) => (guestOf || expiresAt ? [] : [id])) ?? []
  )

  // Where the list isn't available, the server still turns away everyone else.
  const people = company ? found?.people.filter(({ id }) => colleagues.has(id)) : found?.people

  return { people: isLoading ? undefined : people, isError, isFetching, refetch }
}
