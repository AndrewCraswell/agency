import { useGetOrganizationQuery } from "../../../shared/api/reviewApi.ts"

/** On someone's own computer, and on a dashboard with one project, there is no organization to set up. */
export function useHasOrganization(): boolean {
  return useGetOrganizationQuery().data !== undefined
}
