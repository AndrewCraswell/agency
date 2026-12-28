import type { WorkOS } from "@workos-inc/node"
import type { CompanyRecords } from "./companyRecords.ts"
import type { CompanyLook } from "./companyTeams.ts"
import { nameOf } from "./personName.ts"
import type { Role } from "./role.ts"
import { readRole } from "./workosMembers.ts"

export interface Member {
  id: string
  name: string
  email: string
  role: Role
  /** Their place in the company at WorkOS. */
  membershipId: string
}

export interface CompanyMembersOptions {
  workos: Pick<WorkOS, "userManagement">
  records: Pick<CompanyRecords, "findRemoved" | "listInvitations">
}

/** Reads who works at a company, and who is invited. */
export function companyMembers({ workos, records }: CompanyMembersOptions) {
  const { userManagement: users } = workos

  /** Everyone who works there now. */
  async function readMembers({ company }: CompanyLook): Promise<Member[]> {
    const organizationId = company.workosOrganizationId

    const [memberships, accounts] = await Promise.all([
      users.listOrganizationMemberships({ organizationId, statuses: ["active"] }).then((list) => list.autoPagination()),
      users.listUsers({ organizationId }).then((list) => list.autoPagination())
    ])

    const accountOf = new Map(accounts.map((account) => [account.id, account]))

    const members = memberships.flatMap((membership) => {
      const account = accountOf.get(membership.userId)

      return account
        ? [
            {
              id: account.id,
              name: nameOf(account),
              email: account.email,
              role: readRole(membership),
              membershipId: membership.id
            }
          ]
        : []
    })

    const removed = await records.findRemoved(
      company.organizationId,
      members.map(({ email }) => email)
    )

    return members.filter(({ email }) => !removed.has(email))
  }

  /** Someone can have accepted at WorkOS already. They count as invited until they have joined. */
  async function readEveryone(look: CompanyLook) {
    const [invited, members] = await Promise.all([
      records.listInvitations(look.company.organizationId),
      readMembers(look)
    ])

    const addresses = new Set(invited.map(({ email }) => email))

    return { invited, members: members.filter(({ email }) => !addresses.has(email.toLowerCase())) }
  }

  return { readEveryone }
}
