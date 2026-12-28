import type { WorkOS } from "@workos-inc/node"
import type { Keep } from "./claims.ts"
import type { Role } from "./role.ts"
import { readRole } from "./workosMembers.ts"

export interface Place {
  /** The organization at WorkOS. */
  organizationId: string
  userId: string
  role: Role
}

/** Puts someone into an organization at WorkOS with this role, also when they are in it already. */
export async function givePlace(
  { userManagement: users }: Pick<WorkOS, "userManagement">,
  { organizationId, userId, role }: Place,
  keep: Keep
): Promise<void> {
  const { data } = await users.listOrganizationMemberships({ organizationId, userId, statuses: ["active"] })
  const [membership] = data
  await keep()

  if (!membership) {
    await users.createOrganizationMembership({ organizationId, userId, roleSlug: role })
  } else if (readRole(membership) !== role) {
    await users.updateOrganizationMembership(membership.id, { roleSlug: role })
  }
}
