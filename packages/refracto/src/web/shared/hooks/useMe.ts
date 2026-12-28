import type { Person } from "../../../review/model.ts"
import { useGetProjectQuery } from "../api/reviewApi.ts"

/** Returns the person who is reviewing, and says whether someone else is that person. */
export function useMe() {
  const { data } = useGetProjectQuery()
  const me = data?.me ?? null

  /** An organization's list knows people by another ID than their reviews do, and both have the address. */
  const isMe = (person: Person | null | undefined) =>
    Boolean(person && me && (person.id === me.id || (person.email !== null && person.email === me.email)))

  return {
    me,
    isMe,
    /** People see themselves as "You". */
    nameOf: (person: Person) => (isMe(person) ? "You" : person.name)
  }
}
