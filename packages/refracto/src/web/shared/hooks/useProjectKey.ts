import { useGetProjectQuery } from "../api/reviewApi.ts"
import { NO_PROJECT, projectKeyOf } from "../state/recentlyOpened.ts"

/** Tells the open project from every other one. Undefined while nobody knows yet which one is open. */
export function useProjectKey(): string | undefined {
  const { data, isError } = useGetProjectQuery()

  if (data) {
    return projectKeyOf(data)
  }

  return isError ? NO_PROJECT : undefined
}
