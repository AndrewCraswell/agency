import type { Person } from "../../../../review/model.ts"
import { useGetProjectQuery } from "../../../shared/api/reviewApi.ts"
import { useGetAccountQuery } from "../../../shared/api/signInApi.ts"

/** Returns who is signed in. On a page without a project, only the sign-in knows that. */
export function useAccount(): Pick<Person, "email" | "name"> | null {
  const project = useGetProjectQuery()
  const account = useGetAccountQuery(undefined, { skip: !project.isError })

  return project.data?.me ?? account.data ?? null
}
