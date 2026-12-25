import { useOrganization } from "../context"

export function useReportContext() {
  const organization = useOrganization()
  const { report } = organization.queries

  if (!report) {
    throw new Error("Select a report before opening its details.")
  }

  return { ...organization, report }
}
