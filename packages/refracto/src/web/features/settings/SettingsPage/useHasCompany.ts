import { useGetCompanyQuery } from "../../../shared/api/reviewApi.ts"

/** On someone's own computer, and on a dashboard with one project, there is no company to set up. */
export function useHasCompany(): boolean {
  return useGetCompanyQuery().data !== undefined
}
