import type { WorkOS } from "@workos-inc/node"
import type { OrganizationRecords } from "./organizationRecords.ts"
import type { OrganizationLook } from "./organizationTeams.ts"
import { nameOf } from "./personName.ts"
import type { Role } from "./role.ts"
import { readRole } from "./workosMembers.ts"

export interface Member {
  id: string
  name: string
  email: string
  role: Role
  /** Their place in the organization at WorkOS. */
  membershipId: string
}

export interface OrganizationMembersOptions {
  workos: Pick<WorkOS, "userManagement">
  records: Pick<OrganizationRecords, "findRemoved" | "listInvitations">
}

/** Any of the organization's projects. */
interface Place {
  organization: Pick<OrganizationLook["organization"], "organizationId" | "workosOrganizationId">
}

/** Reads who works at an organization, and who is invited. */
export function organizationMembers({ workos, records }: OrganizationMembersOptions) {
  const { userManagement: users } = workos

  /** Everyone who works there now. */
  async function readMembers({ organization }: Place): Promise<Member[]> {
    const organizationId = organization.workosOrganizationId

    const [memberships, accounts] = await Promise.all([
      users.listOrganizationMemberships({ organizationId, statuses: ["active"] }).then((list) => list.autoPagination()),
      users.listUsers({ organizationId }).then((list) => list.autoPagination())
    ])

    const accountOf = new Map(accounts.map((account) => [account.id, account]))

    const members = memberships.flatMap((membership) => {
      const account = accountOf.get(membership.userId)
      const role = readRole(membership)

      return account && role
        ? [
            {
              id: account.id,
              name: nameOf(account),
              email: account.email,
              role,
              membershipId: membership.id
            }
          ]
        : []
    })

    const removed = await records.findRemoved(
      organization.organizationId,
      members.map(({ email }) => email)
    )

    return members.filter(({ email }) => !removed.has(email))
  }

  /** Someone can have accepted at WorkOS already. They count as invited until they have joined. */
  async function readEveryone(look: Place) {
    const [invited, members] = await Promise.all([
      records.listInvitations(look.organization.organizationId),
      readMembers(look)
    ])

    const addresses = new Set(invited.map(({ email }) => email))

    return { invited, members: members.filter(({ email }) => !addresses.has(email.toLowerCase())) }
  }

  return { readEveryone }
}
