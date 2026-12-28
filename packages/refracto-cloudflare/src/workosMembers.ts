import type { OrganizationMembership, WorkOS } from "@workos-inc/node"
import type { Members } from "./members.ts"
import { ROLES, type Role } from "./role.ts"

/**
 * Reads who works at an organization from WorkOS. The roles there have the same names as here: admin, reviewer, and
 * viewer.
 */
export function workosMembers({ userManagement: users }: Pick<WorkOS, "userManagement">): Members {
  return {
    async findRole(userId, organizationId) {
      const { data } = await users.listOrganizationMemberships({
        userId,
        organizationId,
        statuses: ["active", "inactive"]
      })

      const membership = data.find(({ status }) => status === "active") ?? data[0]

      if (!membership) {
        return null
      }

      return membership.status === "inactive" ? "inactive" : readRole(membership)
    },
    async listRoles(userId) {
      const memberships = await users.listOrganizationMemberships({ userId, statuses: ["active"] })
      const all = await memberships.autoPagination()

      return new Map(all.map((membership) => [membership.organizationId, readRole(membership)]))
    }
  }
}

export function readRole({ role, roles = [] }: Pick<OrganizationMembership, "role" | "roles">): Role {
  const slugs = new Set([role, ...roles].map(({ slug }) => slug))

  // A role that Refracto doesn't know, such as WorkOS's own "member", only lets someone look.
  return ROLES.find((known) => slugs.has(known)) ?? "viewer"
}
