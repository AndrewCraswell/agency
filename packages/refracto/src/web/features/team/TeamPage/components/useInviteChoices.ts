import {
  useGetOrganizationPeopleQuery,
  useGetOrganizationProjectsQuery,
  useGetOrganizationQuery,
  useGetOrganizationTeamsQuery
} from "../../../../shared/api/reviewApi.ts"
import { useMe } from "../../../../shared/hooks/useMe.ts"
import { findOutside, listOwnDomains } from "./invitedAddresses.ts"

/**
 * Says what someone can choose for the people with these addresses. Nobody can be invited before all of it is there,
 * because someone from outside would get more than an admin meant to give them.
 */
export function useInviteChoices(addresses: readonly string[]) {
  const { me } = useMe()
  const { data: people } = useGetOrganizationPeopleQuery()
  const organization = useGetOrganizationQuery()
  const teams = useGetOrganizationTeamsQuery()
  const projects = useGetOrganizationProjectsQuery()

  if (!organization.data || !teams.data || !projects.data) {
    const failed = [organization, teams, projects].filter(({ data, error }) => !data && error !== undefined)

    return {
      isReady: false,
      failure:
        failed.length > 0
          ? {
              error: failed[0]?.error,
              isRetrying: failed.some(({ isFetching }) => isFetching),
              onRetry() {
                for (const { refetch } of failed) {
                  void refetch()
                }
              }
            }
          : null
    } as const
  }

  const { name, domains } = organization.data
  const outside = findOutside(addresses, listOwnDomains(domains, me?.email))
  const known = addresses.find((address) => people?.people.some(({ email }) => email?.toLowerCase() === address))

  return {
    isReady: true,
    organization: name,
    teams: teams.data.teams,
    projects: projects.data,
    isOutside: outside.length > 0,
    problem: findProblem({ known, isMixed: outside.length > 0 && outside.length < addresses.length, name })
  } as const
}

function findProblem({ known, isMixed, name }: { known: string | undefined; isMixed: boolean; name: string }) {
  if (known) {
    return `${known} is on the list already.`
  }

  return isMixed ? `Invite people from outside ${name} on their own.` : undefined
}
