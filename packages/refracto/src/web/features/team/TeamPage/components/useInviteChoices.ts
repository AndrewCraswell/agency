import {
  useGetCompanyPeopleQuery,
  useGetCompanyProjectsQuery,
  useGetCompanyQuery,
  useGetCompanyTeamsQuery
} from "../../../../shared/api/reviewApi.ts"
import { useMe } from "../../../../shared/hooks/useMe.ts"
import { findOutside, listOwnDomains } from "./invitedAddresses.ts"

/** Says what someone can choose for the people with these addresses. */
export function useInviteChoices(addresses: readonly string[]) {
  const { me } = useMe()
  const { data: company } = useGetCompanyQuery()
  const { data: people } = useGetCompanyPeopleQuery()
  const { data: companyTeams } = useGetCompanyTeamsQuery()
  const { data: projects = [] } = useGetCompanyProjectsQuery()

  const outside = findOutside(addresses, listOwnDomains(company?.domains ?? [], me?.email))
  const known = addresses.find((address) => people?.people.some(({ email }) => email?.toLowerCase() === address))
  // Without a list of projects, there is nothing that a guest could open.
  const isOutside = outside.length > 0 && projects.length > 0
  const name = company?.name ?? "your company"

  return {
    company: name,
    teams: companyTeams?.teams ?? [],
    projects,
    isOutside,
    problem: findProblem({ known, isMixed: isOutside && outside.length < addresses.length, name })
  }
}

function findProblem({ known, isMixed, name }: { known: string | undefined; isMixed: boolean; name: string }) {
  if (known) {
    return `${known} is on the list already.`
  }

  return isMixed ? `Invite people from outside ${name} on their own.` : undefined
}
