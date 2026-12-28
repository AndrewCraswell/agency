import type { WorkOS } from "@workos-inc/node"
import type { Role } from "./role.ts"
import { readRole } from "./workosMembers.ts"

export interface Place {
  /** The company at WorkOS. */
  organizationId: string
  userId: string
  role: Role
}

/** Puts someone into a company at WorkOS with this role, also when they are in it already. Returns the ID of their place when this made it. */
export async function givePlace(
  { userManagement: users }: Pick<WorkOS, "userManagement">,
  { organizationId, userId, role }: Place
): Promise<string | null> {
  const { data } = await users.listOrganizationMemberships({ organizationId, userId, statuses: ["active"] })
  const [membership] = data

  if (!membership) {
    return (await users.createOrganizationMembership({ organizationId, userId, roleSlug: role })).id
  }

  if (readRole(membership) !== role) {
    await users.updateOrganizationMembership(membership.id, { roleSlug: role })
  }

  return null
}
