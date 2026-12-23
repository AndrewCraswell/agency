import type { Person } from "../../../review/model.ts"
import { useGetProjectQuery } from "../api/reviewApi.ts"

/** Returns the person who is reviewing, and says whether someone else is that person. */
export function useMe() {
  const { data } = useGetProjectQuery()
  const me = data?.me ?? null

  return {
    me,
    isMe: (person: Person | null | undefined) => Boolean(person && person.id === me?.id),
    /** People see themselves as "You". */
    nameOf: (person: Person) => (person.id === me?.id ? "You" : person.name)
  }
}
